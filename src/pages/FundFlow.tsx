import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { ArrowLeft, Plus, Trash2, CalendarIcon, DollarSign, TrendingUp, TrendingDown, Wallet, Save, Eye, Printer, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { Link, useNavigate } from "react-router-dom";
import logo from "@/assets/logo.png";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from "recharts";

interface LineItem {
  id?: string;
  particulars: string;
  amount: number;
  sort_order: number;
}

interface FundFlowEntry {
  id: string;
  entry_date: string;
  opening_balance: number;
  closing_balance: number;
  total_received: number;
  total_payment: number;
  total_advance: number;
  closing_cash_in_hand: number;
  created_at: string;
}

interface FundFlowItem {
  id: string;
  entry_id: string;
  item_type: string;
  particulars: string;
  amount: number;
  sort_order: number;
}

const FundFlow = () => {
  const { user, loading: authLoading } = useAuth();
  const { isAdmin } = useUserRole(user?.id);
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const printRef = useRef<HTMLDivElement>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [viewEntry, setViewEntry] = useState<FundFlowEntry | null>(null);
  const [viewOpen, setViewOpen] = useState(false);
  const [editEntry, setEditEntry] = useState<FundFlowEntry | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editOpeningBalance, setEditOpeningBalance] = useState("");
  const [editDate, setEditDate] = useState<Date>(new Date());
  const [editReceivedItems, setEditReceivedItems] = useState<LineItem[]>([]);
  const [editPaymentItems, setEditPaymentItems] = useState<LineItem[]>([]);
  const [editAdvanceItems, setEditAdvanceItems] = useState<LineItem[]>([]);
  const [entryDate, setEntryDate] = useState<Date>(new Date());
  const [openingBalance, setOpeningBalance] = useState("");

  const [receivedItems, setReceivedItems] = useState<LineItem[]>([{ particulars: "", amount: 0, sort_order: 0 }]);
  const [paymentItems, setPaymentItems] = useState<LineItem[]>([{ particulars: "", amount: 0, sort_order: 0 }]);
  const [advanceItems, setAdvanceItems] = useState<LineItem[]>([{ particulars: "", amount: 0, sort_order: 0 }]);

  const [filterDate, setFilterDate] = useState<Date>(new Date());

  useEffect(() => {
    if (!authLoading && !user) navigate("/auth");
  }, [authLoading, user, navigate]);

  // Fetch entries for selected month
  const { data: entries = [], isLoading } = useQuery({
    queryKey: ["fund-flow-entries", format(filterDate, "yyyy-MM")],
    queryFn: async () => {
      const startOfMonth = format(new Date(filterDate.getFullYear(), filterDate.getMonth(), 1), "yyyy-MM-dd");
      const endOfMonth = format(new Date(filterDate.getFullYear(), filterDate.getMonth() + 1, 0), "yyyy-MM-dd");
      const { data, error } = await supabase
        .from("fund_flow_entries")
        .select("*")
        .gte("entry_date", startOfMonth)
        .lte("entry_date", endOfMonth)
        .order("entry_date", { ascending: false });
      if (error) throw error;
      return data as FundFlowEntry[];
    },
    enabled: !!user,
  });

  // Fetch items for viewed entry
  const { data: viewItems = [] } = useQuery({
    queryKey: ["fund-flow-items", viewEntry?.id],
    queryFn: async () => {
      if (!viewEntry) return [];
      const { data, error } = await supabase
        .from("fund_flow_items")
        .select("*")
        .eq("entry_id", viewEntry.id)
        .order("sort_order");
      if (error) throw error;
      return data as FundFlowItem[];
    },
    enabled: !!viewEntry,
  });

  // Fetch items for the entry being edited
  const { data: editItems = [] } = useQuery({
    queryKey: ["fund-flow-items-edit", editEntry?.id],
    queryFn: async () => {
      if (!editEntry) return [];
      const { data, error } = await supabase
        .from("fund_flow_items")
        .select("*")
        .eq("entry_id", editEntry.id)
        .order("sort_order");
      if (error) throw error;
      return data as FundFlowItem[];
    },
    enabled: !!editEntry,
  });

  // Populate edit form when items load
  useEffect(() => {
    if (!editEntry) return;
    const rcv = editItems.filter((i) => i.item_type === "received").map((i) => ({ id: i.id, particulars: i.particulars, amount: i.amount, sort_order: i.sort_order }));
    const pay = editItems.filter((i) => i.item_type === "payment").map((i) => ({ id: i.id, particulars: i.particulars, amount: i.amount, sort_order: i.sort_order }));
    const adv = editItems.filter((i) => i.item_type === "advance").map((i) => ({ id: i.id, particulars: i.particulars, amount: i.amount, sort_order: i.sort_order }));
    setEditReceivedItems(rcv.length > 0 ? rcv : [{ particulars: "", amount: 0, sort_order: 0 }]);
    setEditPaymentItems(pay.length > 0 ? pay : [{ particulars: "", amount: 0, sort_order: 0 }]);
    setEditAdvanceItems(adv.length > 0 ? adv : [{ particulars: "", amount: 0, sort_order: 0 }]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editItems.length, editEntry?.id]);

  const openEditDialog = (entry: FundFlowEntry) => {
    setEditEntry(entry);
    setEditOpeningBalance(String(entry.opening_balance));
    setEditDate(new Date(entry.entry_date + "T00:00:00"));
    setEditOpen(true);
  };

  const editTotalReceived = editReceivedItems.reduce((s, i) => s + (Number(i.amount) || 0), 0);
  const editTotalPayment = editPaymentItems.reduce((s, i) => s + (Number(i.amount) || 0), 0);
  const editTotalAdvance = editAdvanceItems.reduce((s, i) => s + (Number(i.amount) || 0), 0);
  const editOb = Number(editOpeningBalance) || 0;
  const editClosingBalance = editOb + editTotalReceived - editTotalPayment;
  const editClosingCashInHand = editClosingBalance - editTotalAdvance;

  const addEditItem = (type: "received" | "payment" | "advance") => {
    const setter = type === "received" ? setEditReceivedItems : type === "payment" ? setEditPaymentItems : setEditAdvanceItems;
    setter((prev) => [...prev, { particulars: "", amount: 0, sort_order: prev.length }]);
  };

  const updateEditItem = (type: "received" | "payment" | "advance", index: number, field: "particulars" | "amount", value: string) => {
    const setter = type === "received" ? setEditReceivedItems : type === "payment" ? setEditPaymentItems : setEditAdvanceItems;
    setter((prev) => prev.map((item, i) => i === index ? { ...item, [field]: field === "amount" ? Number(value) || 0 : value } : item));
  };

  const removeEditItem = (type: "received" | "payment" | "advance", index: number) => {
    const setter = type === "received" ? setEditReceivedItems : type === "payment" ? setEditPaymentItems : setEditAdvanceItems;
    setter((prev) => prev.filter((_, i) => i !== index));
  };

  const totalReceived = receivedItems.reduce((s, i) => s + (Number(i.amount) || 0), 0);
  const totalPayment = paymentItems.reduce((s, i) => s + (Number(i.amount) || 0), 0);
  const totalAdvance = advanceItems.reduce((s, i) => s + (Number(i.amount) || 0), 0);
  const ob = Number(openingBalance) || 0;
  const totalCash = ob + totalReceived;
  const closingBalance = totalCash - totalPayment;
  const closingCashInHand = closingBalance - totalAdvance;

  const addItem = (type: "received" | "payment" | "advance") => {
    const setter = type === "received" ? setReceivedItems : type === "payment" ? setPaymentItems : setAdvanceItems;
    setter((prev) => [...prev, { particulars: "", amount: 0, sort_order: prev.length }]);
  };

  const updateItem = (type: "received" | "payment" | "advance", index: number, field: "particulars" | "amount", value: string) => {
    const setter = type === "received" ? setReceivedItems : type === "payment" ? setPaymentItems : setAdvanceItems;
    setter((prev) => prev.map((item, i) => i === index ? { ...item, [field]: field === "amount" ? Number(value) || 0 : value } : item));
  };

  const removeItem = (type: "received" | "payment" | "advance", index: number) => {
    const setter = type === "received" ? setReceivedItems : type === "payment" ? setPaymentItems : setAdvanceItems;
    setter((prev) => prev.filter((_, i) => i !== index));
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const { data: entry, error: entryError } = await supabase
        .from("fund_flow_entries")
        .insert({
          entry_date: format(entryDate, "yyyy-MM-dd"),
          opening_balance: ob,
          closing_balance: closingBalance,
          total_received: totalReceived,
          total_payment: totalPayment,
          total_advance: totalAdvance,
          closing_cash_in_hand: closingCashInHand,
          created_by: user?.id,
        })
        .select()
        .single();
      if (entryError) throw entryError;

      const allItems = [
        ...receivedItems.filter((i) => i.particulars.trim()).map((i, idx) => ({ entry_id: entry.id, item_type: "received", particulars: i.particulars, amount: i.amount, sort_order: idx })),
        ...paymentItems.filter((i) => i.particulars.trim()).map((i, idx) => ({ entry_id: entry.id, item_type: "payment", particulars: i.particulars, amount: i.amount, sort_order: idx })),
        ...advanceItems.filter((i) => i.particulars.trim()).map((i, idx) => ({ entry_id: entry.id, item_type: "advance", particulars: i.particulars, amount: i.amount, sort_order: idx })),
      ];

      if (allItems.length > 0) {
        const { error: itemsError } = await supabase.from("fund_flow_items").insert(allItems);
        if (itemsError) throw itemsError;
      }
    },
    onSuccess: () => {
      toast({ title: "✅ ফান্ড ফ্লো সেভ হয়েছে" });
      queryClient.invalidateQueries({ queryKey: ["fund-flow-entries"] });
      resetForm();
      setCreateOpen(false);
    },
    onError: () => toast({ title: "সেভ করতে সমস্যা হয়েছে", variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("fund_flow_entries").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: "✅ ডিলিট হয়েছে" });
      queryClient.invalidateQueries({ queryKey: ["fund-flow-entries"] });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async () => {
      if (!editEntry) return;
      const { error: entryError } = await supabase
        .from("fund_flow_entries")
        .update({
          entry_date: format(editDate, "yyyy-MM-dd"),
          opening_balance: editOb,
          closing_balance: editClosingBalance,
          total_received: editTotalReceived,
          total_payment: editTotalPayment,
          total_advance: editTotalAdvance,
          closing_cash_in_hand: editClosingCashInHand,
          updated_at: new Date().toISOString(),
        })
        .eq("id", editEntry.id);
      if (entryError) throw entryError;

      // Delete all existing items then re-insert
      const { error: deleteErr } = await supabase.from("fund_flow_items").delete().eq("entry_id", editEntry.id);
      if (deleteErr) throw deleteErr;

      const allItems = [
        ...editReceivedItems.filter((i) => i.particulars.trim()).map((i, idx) => ({ entry_id: editEntry.id, item_type: "received", particulars: i.particulars, amount: i.amount, sort_order: idx })),
        ...editPaymentItems.filter((i) => i.particulars.trim()).map((i, idx) => ({ entry_id: editEntry.id, item_type: "payment", particulars: i.particulars, amount: i.amount, sort_order: idx })),
        ...editAdvanceItems.filter((i) => i.particulars.trim()).map((i, idx) => ({ entry_id: editEntry.id, item_type: "advance", particulars: i.particulars, amount: i.amount, sort_order: idx })),
      ];
      if (allItems.length > 0) {
        const { error: insertErr } = await supabase.from("fund_flow_items").insert(allItems);
        if (insertErr) throw insertErr;
      }
    },
    onSuccess: () => {
      toast({ title: "✅ আপডেট হয়েছে" });
      queryClient.invalidateQueries({ queryKey: ["fund-flow-entries"] });
      queryClient.invalidateQueries({ queryKey: ["fund-flow-items"] });
      queryClient.invalidateQueries({ queryKey: ["fund-flow-items-edit"] });
      setEditOpen(false);
      setEditEntry(null);
    },
    onError: () => toast({ title: "আপডেট করতে সমস্যা হয়েছে", variant: "destructive" }),
  });

  const resetForm = () => {
    setOpeningBalance("");
    setReceivedItems([{ particulars: "", amount: 0, sort_order: 0 }]);
    setPaymentItems([{ particulars: "", amount: 0, sort_order: 0 }]);
    setAdvanceItems([{ particulars: "", amount: 0, sort_order: 0 }]);
    setEntryDate(new Date());
  };

  const handlePrint = () => {
    if (!printRef.current) return;
    const printContent = printRef.current.innerHTML;
    const printWindow = window.open("", "_blank");
    if (!printWindow) return;
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Daily Fund Flow Statement - ${viewEntry ? format(new Date(viewEntry.entry_date), "dd/MM/yyyy") : ""}</title>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; padding: 20px; color: #111; font-size: 13px; }
          .header { text-align: center; margin-bottom: 15px; border-bottom: 2px solid #333; padding-bottom: 10px; }
          .header h1 { font-size: 18px; font-weight: bold; }
          .header .date { text-align: right; font-size: 13px; margin-top: 5px; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
          th, td { border: 1px solid #999; padding: 5px 8px; text-align: left; font-size: 12px; }
          th { background: #f0f0f0; font-weight: bold; }
          .amount { text-align: right; }
          .total-row { font-weight: bold; background: #f5f5f5; }
          .section-header { font-weight: bold; background: #e8e8e8; }
          .closing-row { font-weight: bold; font-size: 13px; }
          .negative { color: #d32f2f; }
          .footer { margin-top: 40px; display: flex; justify-content: space-between; font-size: 12px; }
          .footer div { text-align: center; min-width: 120px; }
          .footer .line { border-top: 1px solid #333; margin-top: 30px; padding-top: 5px; }
          @media print { body { padding: 10px; } }
        </style>
      </head>
      <body>${printContent}</body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => printWindow.print(), 300);
  };

  if (authLoading) return <div className="min-h-screen mesh-bg flex items-center justify-center"><p className="text-muted-foreground">লোড হচ্ছে...</p></div>;
  if (!user) return null;

  const fmtTk = (v: number) => v.toLocaleString("bn-BD", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const ItemSection = ({ title, items, type, icon }: { title: string; items: LineItem[]; type: "received" | "payment" | "advance"; icon: React.ReactNode }) => (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-semibold flex items-center gap-2 text-foreground">{icon} {title}</h4>
        <Button size="sm" variant="outline" className="gap-1 text-xs" onClick={() => addItem(type)}><Plus className="h-3 w-3" /> যোগ করুন</Button>
      </div>
      {items.map((item, idx) => (
        <div key={idx} className="flex gap-2 items-center">
          <Input placeholder="বিবরণ" value={item.particulars} onChange={(e) => updateItem(type, idx, "particulars", e.target.value)} className="flex-1 bg-white/50 border-white/40" />
          <Input type="number" placeholder="টাকা" value={item.amount || ""} onChange={(e) => updateItem(type, idx, "amount", e.target.value)} className="w-28 bg-white/50 border-white/40" />
          {items.length > 1 && <Button size="icon" variant="ghost" onClick={() => removeItem(type, idx)} className="h-8 w-8 text-destructive"><Trash2 className="h-3.5 w-3.5" /></Button>}
        </div>
      ))}
      <div className="text-right text-sm font-bold text-foreground">
        মোট: ৳{(type === "received" ? totalReceived : type === "payment" ? totalPayment : totalAdvance).toLocaleString("bn-BD")}
      </div>
    </div>
  );

  // Printable content matching Excel layout
  const PrintableContent = () => {
    if (!viewEntry) return null;
    const received = viewItems.filter((i) => i.item_type === "received");
    const payments = viewItems.filter((i) => i.item_type === "payment");
    const advances = viewItems.filter((i) => i.item_type === "advance");
    const ob = Number(viewEntry.opening_balance);
    const totalRcv = Number(viewEntry.total_received);
    const totalPay = Number(viewEntry.total_payment);
    const totalAdv = Number(viewEntry.total_advance);
    const closBal = Number(viewEntry.closing_balance);
    const closCash = Number(viewEntry.closing_cash_in_hand);

    return (
      <div ref={printRef}>
        <div className="header">
          <h1>Quick-shopbd.com</h1>
          <div className="date">Date:{format(new Date(viewEntry.entry_date), "dd/MM/yyyy")}</div>
        </div>
        <table>
          <thead>
            <tr><th>Particulars</th><th className="amount" style={{ width: "130px" }}>Amount (Tk.)</th></tr>
          </thead>
          <tbody>
            <tr><td><strong>Opening Balance</strong></td><td className={`amount ${ob < 0 ? "negative" : ""}`}>{ob.toFixed(2)}</td></tr>
            <tr className="section-header"><td colSpan={2}>Received:</td></tr>
            {received.map((item, i) => (
              <tr key={i}><td style={{ paddingLeft: "20px" }}>{item.particulars}</td><td className="amount">{Number(item.amount).toFixed(2)}</td></tr>
            ))}
            <tr className="total-row"><td>Total Receiving</td><td className="amount">{totalRcv.toFixed(2)}</td></tr>
            <tr className="total-row"><td><strong>Total Cash (Opening+Total Receiving)</strong></td><td className={`amount ${(ob + totalRcv) < 0 ? "negative" : ""}`}><strong>{(ob + totalRcv).toFixed(2)}</strong></td></tr>
            <tr className="section-header"><td colSpan={2}>Payment :</td></tr>
            {payments.map((item, i) => (
              <tr key={i}><td style={{ paddingLeft: "20px" }}>{item.particulars}</td><td className="amount">{Number(item.amount).toFixed(2)}</td></tr>
            ))}
            <tr className="total-row"><td>Total Payment</td><td className="amount">{totalPay.toFixed(2)}</td></tr>
            <tr className="closing-row"><td><strong>Closing Balance</strong></td><td className={`amount ${closBal < 0 ? "negative" : ""}`}><strong>{closBal.toFixed(2)}</strong></td></tr>
            <tr><td colSpan={2}>&nbsp;</td></tr>
            <tr className="section-header"><td colSpan={2}>Advance/IOU</td></tr>
            {advances.map((item, i) => (
              <tr key={i}><td style={{ paddingLeft: "20px" }}>{item.particulars}</td><td className="amount">{Number(item.amount).toFixed(2)}</td></tr>
            ))}
            <tr className="total-row"><td>Total Advance/IOU</td><td className="amount">{totalAdv.toFixed(2)}</td></tr>
            <tr><td colSpan={2}>&nbsp;</td></tr>
            <tr className="closing-row"><td><strong>Closing Cash in Hand :</strong></td><td className={`amount ${closCash < 0 ? "negative" : ""}`}><strong>{closCash.toFixed(2)}</strong></td></tr>
          </tbody>
        </table>
        <div className="footer">
          <div><div className="line">Checked by</div></div>
          <div><div className="line">Approved by</div></div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen mesh-bg">
      <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
        <div className="absolute top-[-10%] right-[-10%] w-[400px] h-[400px] rounded-full bg-primary/[0.05] animate-blob" />
        <div className="absolute bottom-[-10%] left-[-5%] w-[350px] h-[350px] rounded-full bg-accent/[0.05] animate-blob" style={{ animationDelay: "4s" }} />
      </div>

      {/* Header */}
      <header className="sticky top-0 z-50 glass-strong border-b border-white/20">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link to="/" className="flex items-center gap-2 group">
              <ArrowLeft className="h-5 w-5 text-muted-foreground group-hover:text-primary transition-colors" />
              <div className="relative">
                <img src={logo} alt="Quick-Shop" className="h-8 w-8 relative z-10" />
                <div className="absolute inset-0 bg-primary/20 rounded-full blur-lg" />
              </div>
            </Link>
            <div className="flex items-center gap-2">
              <div className="relative p-1.5 rounded-xl bg-gradient-to-br from-primary/20 to-accent/20">
                <Wallet className="h-5 w-5 text-primary" />
              </div>
              <h1 className="text-lg font-bold bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">ফান্ড ফ্লো</h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button onClick={() => { resetForm(); setCreateOpen(true); }} className="gap-2 bg-gradient-to-r from-primary to-accent text-primary-foreground shadow-lg">
              <Plus className="h-4 w-4" /> নতুন এন্ট্রি
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-6 relative z-10 space-y-6">
        {/* Month filter */}
        <div className="flex items-center gap-3">
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className="gap-2 glass border-white/30">
                <CalendarIcon className="h-4 w-4" />
                {format(filterDate, "MMMM yyyy")}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0 glass-strong" align="start">
              <Calendar mode="single" selected={filterDate} onSelect={(d) => d && setFilterDate(d)} initialFocus className="p-3 pointer-events-auto" />
            </PopoverContent>
          </Popover>
        </div>

        {/* Summary cards */}
        {entries.length > 0 && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: "মোট আয়", value: entries.reduce((s, e) => s + Number(e.total_received), 0), icon: <TrendingUp className="h-4 w-4" />, color: "text-success" },
              { label: "মোট ব্যয়", value: entries.reduce((s, e) => s + Number(e.total_payment), 0), icon: <TrendingDown className="h-4 w-4" />, color: "text-destructive" },
              { label: "মোট অ্যাডভান্স", value: entries.reduce((s, e) => s + Number(e.total_advance), 0), icon: <DollarSign className="h-4 w-4" />, color: "text-warning" },
              { label: "শেষ ব্যালেন্স", value: entries[0]?.closing_cash_in_hand || 0, icon: <Wallet className="h-4 w-4" />, color: "text-primary" },
            ].map((stat, i) => (
              <Card key={i} className="glass border-white/30">
                <CardContent className="p-3 text-center">
                  <div className={cn("flex items-center justify-center gap-1 text-xs mb-1", stat.color)}>{stat.icon} {stat.label}</div>
                  <p className={cn("text-lg font-bold", stat.color)}>৳{fmtTk(Number(stat.value))}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Monthly Line Chart */}
        {entries.length > 0 && (
          <Card className="glass border-white/30">
            <CardHeader className="pb-2 pt-4 px-4">
              <CardTitle className="text-sm font-semibold text-foreground flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-primary" />
                {format(filterDate, "MMMM yyyy")} — দৈনিক আয় বনাম ব্যয়
              </CardTitle>
            </CardHeader>
            <CardContent className="px-2 pb-4">
              <ResponsiveContainer width="100%" height={240}>
                <LineChart
                  data={[...entries]
                    .sort((a, b) => a.entry_date.localeCompare(b.entry_date))
                    .map((e) => ({
                      day: format(new Date(e.entry_date + "T00:00:00"), "d MMM"),
                      আয়: Number(e.total_received),
                      ব্যয়: Number(e.total_payment),
                      "ক্যাশ ইন হ্যান্ড": Number(e.closing_cash_in_hand),
                    }))}
                  margin={{ top: 8, right: 16, left: 0, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.4} />
                  <XAxis
                    dataKey="day"
                    tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                    tickLine={false}
                    axisLine={false}
                    interval={entries.length > 10 ? 2 : 0}
                  />
                  <YAxis
                    tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v)}
                    width={40}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "hsl(var(--popover))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: "8px",
                      fontSize: 12,
                      color: "hsl(var(--popover-foreground))",
                    }}
                    formatter={(value: number) => [`৳${value.toLocaleString("bn-BD")}`, undefined]}
                  />
                  <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                  <Line
                    type="monotone"
                    dataKey="আয়"
                    stroke="hsl(142, 71%, 45%)"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: "hsl(142, 71%, 45%)" }}
                    activeDot={{ r: 6 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="ব্যয়"
                    stroke="hsl(var(--destructive))"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: "hsl(var(--destructive))" }}
                    activeDot={{ r: 6 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="ক্যাশ ইন হ্যান্ড"
                    stroke="hsl(var(--primary))"
                    strokeWidth={2}
                    strokeDasharray="5 3"
                    dot={{ r: 3 }}
                    activeDot={{ r: 5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        )}

        {/* Entries list */}
        {isLoading ? (
          <p className="text-center text-muted-foreground">লোড হচ্ছে...</p>
        ) : entries.length === 0 ? (
          <Card className="glass border-white/30">
            <CardContent className="p-8 text-center text-muted-foreground">
              <Wallet className="h-12 w-12 mx-auto mb-3 opacity-30" />
              <p>এই মাসে কোনো এন্ট্রি নেই</p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-3">
            {entries.map((entry) => (
              <Card key={entry.id} className="glass border-white/30 card-hover cursor-pointer" onClick={() => { setViewEntry(entry); setViewOpen(true); }}>
                <CardContent className="p-4">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <CalendarIcon className="h-4 w-4 text-primary" />
                      <span className="font-bold text-foreground">{format(new Date(entry.entry_date), "dd MMM yyyy")}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={(e) => { e.stopPropagation(); setViewEntry(entry); setViewOpen(true); }}>
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-primary" onClick={(e) => { e.stopPropagation(); openEditDialog(entry); }}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      {isAdmin && (
                        <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={(e) => { e.stopPropagation(); deleteMutation.mutate(entry.id); }}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="text-center p-2 rounded-lg bg-success/10">
                      <p className="text-muted-foreground">আয়</p>
                      <p className="font-bold text-success">৳{fmtTk(Number(entry.total_received))}</p>
                    </div>
                    <div className="text-center p-2 rounded-lg bg-destructive/10">
                      <p className="text-muted-foreground">ব্যয়</p>
                      <p className="font-bold text-destructive">৳{fmtTk(Number(entry.total_payment))}</p>
                    </div>
                    <div className="text-center p-2 rounded-lg bg-primary/10">
                      <p className="text-muted-foreground">ক্যাশ</p>
                      <p className={cn("font-bold", Number(entry.closing_cash_in_hand) >= 0 ? "text-primary" : "text-destructive")}>
                        ৳{fmtTk(Number(entry.closing_cash_in_hand))}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </main>

      {/* Create Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="glass-strong max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-foreground">নতুন ফান্ড ফ্লো এন্ট্রি</DialogTitle>
            <DialogDescription>দৈনিক আয়-ব্যয়ের হিসাব যোগ করুন</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">তারিখ</label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className="w-full gap-2 justify-start text-sm bg-white/50 border-white/40">
                      <CalendarIcon className="h-3.5 w-3.5" />
                      {format(entryDate, "dd/MM/yyyy")}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0 glass-strong" align="start">
                    <Calendar mode="single" selected={entryDate} onSelect={(d) => d && setEntryDate(d)} initialFocus className="p-3 pointer-events-auto" />
                  </PopoverContent>
                </Popover>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">ওপেনিং ব্যালেন্স</label>
                <Input type="number" placeholder="০" value={openingBalance} onChange={(e) => setOpeningBalance(e.target.value)} className="bg-white/50 border-white/40" />
              </div>
            </div>

            <Separator />
            <ItemSection title="আয় (Received)" items={receivedItems} type="received" icon={<TrendingUp className="h-4 w-4 text-success" />} />
            <Separator />
            <ItemSection title="ব্যয় (Payment)" items={paymentItems} type="payment" icon={<TrendingDown className="h-4 w-4 text-destructive" />} />
            <Separator />
            <ItemSection title="অ্যাডভান্স/IOU" items={advanceItems} type="advance" icon={<DollarSign className="h-4 w-4 text-warning" />} />

            <Separator />
            <div className="space-y-2 p-3 rounded-xl bg-primary/5 border border-primary/20">
              <div className="flex justify-between text-sm"><span className="text-muted-foreground">মোট ক্যাশ (ওপেনিং + আয়)</span><span className="font-bold text-foreground">৳{fmtTk(totalCash)}</span></div>
              <div className="flex justify-between text-sm"><span className="text-muted-foreground">ক্লোজিং ব্যালেন্স</span><span className="font-bold text-foreground">৳{fmtTk(closingBalance)}</span></div>
              <div className="flex justify-between text-sm"><span className="text-muted-foreground">অ্যাডভান্স/IOU</span><span className="font-bold text-warning">৳{fmtTk(totalAdvance)}</span></div>
              <Separator />
              <div className="flex justify-between text-sm font-bold">
                <span>ক্লোজিং ক্যাশ ইন হ্যান্ড</span>
                <span className={cn(closingCashInHand >= 0 ? "text-success" : "text-destructive")}>৳{fmtTk(closingCashInHand)}</span>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>বাতিল</Button>
            <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending} className="gap-2 bg-gradient-to-r from-primary to-accent text-primary-foreground">
              <Save className="h-4 w-4" /> সেভ করুন
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* View Dialog with Print */}
      <Dialog open={viewOpen} onOpenChange={setViewOpen}>
        <DialogContent className="glass-strong max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex items-center justify-between">
              <DialogTitle className="text-foreground">ফান্ড ফ্লো — {viewEntry && format(new Date(viewEntry.entry_date), "dd MMM yyyy")}</DialogTitle>
              <Button size="sm" variant="outline" className="gap-2" onClick={handlePrint}>
                <Printer className="h-4 w-4" /> প্রিন্ট / PDF
              </Button>
            </div>
          </DialogHeader>
          {viewEntry && (
            <div className="space-y-4">
              <div className="flex justify-between p-2 rounded-lg bg-muted/50">
                <span className="text-sm text-muted-foreground">ওপেনিং ব্যালেন্স</span>
                <span className={cn("font-bold text-foreground", Number(viewEntry.opening_balance) < 0 && "text-destructive")}>৳{fmtTk(Number(viewEntry.opening_balance))}</span>
              </div>

              {viewItems.filter((i) => i.item_type === "received").length > 0 && (
                <div className="space-y-1">
                  <h4 className="text-sm font-semibold flex items-center gap-2 text-success"><TrendingUp className="h-4 w-4" /> আয় (Received)</h4>
                  {viewItems.filter((i) => i.item_type === "received").map((item) => (
                    <div key={item.id} className="flex justify-between text-sm pl-6">
                      <span className="text-muted-foreground">{item.particulars}</span>
                      <span className="text-foreground">৳{fmtTk(Number(item.amount))}</span>
                    </div>
                  ))}
                  <div className="flex justify-between text-sm font-bold pl-6 border-t border-white/20 pt-1">
                    <span>মোট আয়</span><span className="text-success">৳{fmtTk(Number(viewEntry.total_received))}</span>
                  </div>
                </div>
              )}

              <div className="flex justify-between p-2 rounded-lg bg-primary/10">
                <span className="text-sm font-semibold">মোট ক্যাশ</span>
                <span className="font-bold text-primary">৳{fmtTk(Number(viewEntry.opening_balance) + Number(viewEntry.total_received))}</span>
              </div>

              {viewItems.filter((i) => i.item_type === "payment").length > 0 && (
                <div className="space-y-1">
                  <h4 className="text-sm font-semibold flex items-center gap-2 text-destructive"><TrendingDown className="h-4 w-4" /> ব্যয় (Payment)</h4>
                  {viewItems.filter((i) => i.item_type === "payment").map((item) => (
                    <div key={item.id} className="flex justify-between text-sm pl-6">
                      <span className="text-muted-foreground">{item.particulars}</span>
                      <span className="text-foreground">৳{fmtTk(Number(item.amount))}</span>
                    </div>
                  ))}
                  <div className="flex justify-between text-sm font-bold pl-6 border-t border-white/20 pt-1">
                    <span>মোট ব্যয়</span><span className="text-destructive">৳{fmtTk(Number(viewEntry.total_payment))}</span>
                  </div>
                </div>
              )}

              <div className="flex justify-between p-2 rounded-lg bg-muted/50">
                <span className="text-sm font-semibold">ক্লোজিং ব্যালেন্স</span>
                <span className={cn("font-bold", Number(viewEntry.closing_balance) < 0 ? "text-destructive" : "text-foreground")}>৳{fmtTk(Number(viewEntry.closing_balance))}</span>
              </div>

              {viewItems.filter((i) => i.item_type === "advance").length > 0 && (
                <div className="space-y-1">
                  <h4 className="text-sm font-semibold flex items-center gap-2 text-warning"><DollarSign className="h-4 w-4" /> অ্যাডভান্স/IOU</h4>
                  {viewItems.filter((i) => i.item_type === "advance").map((item) => (
                    <div key={item.id} className="flex justify-between text-sm pl-6">
                      <span className="text-muted-foreground">{item.particulars}</span>
                      <span className="text-foreground">৳{fmtTk(Number(item.amount))}</span>
                    </div>
                  ))}
                  <div className="flex justify-between text-sm font-bold pl-6 border-t border-white/20 pt-1">
                    <span>মোট অ্যাডভান্স</span><span className="text-warning">৳{fmtTk(Number(viewEntry.total_advance))}</span>
                  </div>
                </div>
              )}

              <div className={cn("flex justify-between p-3 rounded-xl border font-bold", Number(viewEntry.closing_cash_in_hand) >= 0 ? "bg-success/10 border-success/20" : "bg-destructive/10 border-destructive/20")}>
                <span>ক্লোজিং ক্যাশ ইন হ্যান্ড</span>
                <span className={cn(Number(viewEntry.closing_cash_in_hand) >= 0 ? "text-success" : "text-destructive")}>
                  ৳{fmtTk(Number(viewEntry.closing_cash_in_hand))}
                </span>
              </div>
            </div>
          )}

          {/* Hidden printable content */}
          <div className="hidden">
            <PrintableContent />
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog open={editOpen} onOpenChange={(open) => { setEditOpen(open); if (!open) setEditEntry(null); }}>
        <DialogContent className="glass-strong max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-foreground">এন্ট্রি এডিট করুন</DialogTitle>
            <DialogDescription>{editEntry && format(new Date(editEntry.entry_date + "T00:00:00"), "dd MMM yyyy")} — তথ্য পরিবর্তন করুন</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">তারিখ</label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className="w-full gap-2 justify-start text-sm bg-white/50 border-white/40">
                      <CalendarIcon className="h-3.5 w-3.5" />
                      {format(editDate, "dd/MM/yyyy")}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0 glass-strong" align="start">
                    <Calendar mode="single" selected={editDate} onSelect={(d) => d && setEditDate(d)} initialFocus className="p-3 pointer-events-auto" />
                  </PopoverContent>
                </Popover>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">ওপেনিং ব্যালেন্স</label>
                <Input type="number" placeholder="০" value={editOpeningBalance} onChange={(e) => setEditOpeningBalance(e.target.value)} className="bg-white/50 border-white/40" />
              </div>
            </div>

            <Separator />
            {/* Received Items */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold flex items-center gap-2 text-foreground"><TrendingUp className="h-4 w-4 text-success" /> আয় (Received)</h4>
                <Button size="sm" variant="outline" className="gap-1 text-xs" onClick={() => addEditItem("received")}><Plus className="h-3 w-3" /> যোগ করুন</Button>
              </div>
              {editReceivedItems.map((item, idx) => (
                <div key={idx} className="flex gap-2 items-center">
                  <Input placeholder="বিবরণ" value={item.particulars} onChange={(e) => updateEditItem("received", idx, "particulars", e.target.value)} className="flex-1 bg-white/50 border-white/40" />
                  <Input type="number" placeholder="টাকা" value={item.amount || ""} onChange={(e) => updateEditItem("received", idx, "amount", e.target.value)} className="w-28 bg-white/50 border-white/40" />
                  {editReceivedItems.length > 1 && <Button size="icon" variant="ghost" onClick={() => removeEditItem("received", idx)} className="h-8 w-8 text-destructive"><Trash2 className="h-3.5 w-3.5" /></Button>}
                </div>
              ))}
              <div className="text-right text-sm font-bold text-foreground">মোট: ৳{editTotalReceived.toLocaleString("bn-BD")}</div>
            </div>

            <Separator />
            {/* Payment Items */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold flex items-center gap-2 text-foreground"><TrendingDown className="h-4 w-4 text-destructive" /> ব্যয় (Payment)</h4>
                <Button size="sm" variant="outline" className="gap-1 text-xs" onClick={() => addEditItem("payment")}><Plus className="h-3 w-3" /> যোগ করুন</Button>
              </div>
              {editPaymentItems.map((item, idx) => (
                <div key={idx} className="flex gap-2 items-center">
                  <Input placeholder="বিবরণ" value={item.particulars} onChange={(e) => updateEditItem("payment", idx, "particulars", e.target.value)} className="flex-1 bg-white/50 border-white/40" />
                  <Input type="number" placeholder="টাকা" value={item.amount || ""} onChange={(e) => updateEditItem("payment", idx, "amount", e.target.value)} className="w-28 bg-white/50 border-white/40" />
                  {editPaymentItems.length > 1 && <Button size="icon" variant="ghost" onClick={() => removeEditItem("payment", idx)} className="h-8 w-8 text-destructive"><Trash2 className="h-3.5 w-3.5" /></Button>}
                </div>
              ))}
              <div className="text-right text-sm font-bold text-foreground">মোট: ৳{editTotalPayment.toLocaleString("bn-BD")}</div>
            </div>

            <Separator />
            {/* Advance Items */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold flex items-center gap-2 text-foreground"><DollarSign className="h-4 w-4 text-warning" /> অ্যাডভান্স/IOU</h4>
                <Button size="sm" variant="outline" className="gap-1 text-xs" onClick={() => addEditItem("advance")}><Plus className="h-3 w-3" /> যোগ করুন</Button>
              </div>
              {editAdvanceItems.map((item, idx) => (
                <div key={idx} className="flex gap-2 items-center">
                  <Input placeholder="বিবরণ" value={item.particulars} onChange={(e) => updateEditItem("advance", idx, "particulars", e.target.value)} className="flex-1 bg-white/50 border-white/40" />
                  <Input type="number" placeholder="টাকা" value={item.amount || ""} onChange={(e) => updateEditItem("advance", idx, "amount", e.target.value)} className="w-28 bg-white/50 border-white/40" />
                  {editAdvanceItems.length > 1 && <Button size="icon" variant="ghost" onClick={() => removeEditItem("advance", idx)} className="h-8 w-8 text-destructive"><Trash2 className="h-3.5 w-3.5" /></Button>}
                </div>
              ))}
              <div className="text-right text-sm font-bold text-foreground">মোট: ৳{editTotalAdvance.toLocaleString("bn-BD")}</div>
            </div>

            <Separator />
            <div className="space-y-2 p-3 rounded-xl bg-primary/5 border border-primary/20">
              <div className="flex justify-between text-sm"><span className="text-muted-foreground">মোট ক্যাশ</span><span className="font-bold text-foreground">৳{fmtTk(editOb + editTotalReceived)}</span></div>
              <div className="flex justify-between text-sm"><span className="text-muted-foreground">ক্লোজিং ব্যালেন্স</span><span className="font-bold text-foreground">৳{fmtTk(editClosingBalance)}</span></div>
              <div className="flex justify-between text-sm"><span className="text-muted-foreground">অ্যাডভান্স/IOU</span><span className="font-bold text-warning">৳{fmtTk(editTotalAdvance)}</span></div>
              <Separator />
              <div className="flex justify-between text-sm font-bold">
                <span>ক্লোজিং ক্যাশ ইন হ্যান্ড</span>
                <span className={cn(editClosingCashInHand >= 0 ? "text-success" : "text-destructive")}>৳{fmtTk(editClosingCashInHand)}</span>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setEditOpen(false); setEditEntry(null); }}>বাতিল</Button>
            <Button onClick={() => updateMutation.mutate()} disabled={updateMutation.isPending} className="gap-2 bg-gradient-to-r from-primary to-accent text-primary-foreground">
              <Save className="h-4 w-4" /> আপডেট করুন
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default FundFlow;

