import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { ArrowLeft, Plus, Trash2, CalendarIcon, DollarSign, TrendingUp, TrendingDown, Wallet, Save, Eye, Printer, Pencil, BarChart2, Users, LayoutDashboard, CalendarRange, Download, Zap, Target, Activity, ChevronRight, RefreshCw } from "lucide-react";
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
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  BarChart, Bar, Cell,
} from "recharts";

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
  created_by: string | null;
  updated_at: string | null;
  updated_by: string | null;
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
  const { isAdmin, isLoading: roleLoading } = useUserRole(user?.id);
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const printRef = useRef<HTMLDivElement>(null);

  const [showDashboard, setShowDashboard] = useState(true);
  const [showYearly, setShowYearly] = useState(false);
  const [yearlyYear, setYearlyYear] = useState(new Date().getFullYear());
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
  const [showTemplates, setShowTemplates] = useState<"received" | "payment" | "advance" | null>(null);

  // Templates are now fully custom (user-managed via localStorage)

  const STORAGE_KEY = "fundflow_custom_templates";

  const loadCustomTemplates = (): Record<string, string[]> => {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}"); } catch { return {}; }
  };

  const [customTemplates, setCustomTemplates] = useState<Record<string, string[]>>(loadCustomTemplates);
  const [newTemplateName, setNewTemplateName] = useState("");
  const [templateAddingFor, setTemplateAddingFor] = useState<"received" | "payment" | "advance" | null>(null);

  const saveCustomTemplate = (type: "received" | "payment" | "advance", name: string) => {
    if (!name.trim()) return;
    setCustomTemplates((prev) => {
      const updated = { ...prev, [type]: [...(prev[type] || []), name.trim()] };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      return updated;
    });
    setNewTemplateName("");
    setTemplateAddingFor(null);
    toast({ title: `✅ "${name.trim()}" টেমপ্লেটে যোগ হয়েছে` });
  };

  const removeCustomTemplate = (type: string, name: string) => {
    setCustomTemplates((prev) => {
      const updated = { ...prev, [type]: (prev[type] || []).filter((t) => t !== name) };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      return updated;
    });
  };

  const TEMPLATES = {
    received: customTemplates.received || [],
    payment: customTemplates.payment || [],
    advance: customTemplates.advance || [],
  };

  const [receivedItems, setReceivedItems] = useState<LineItem[]>([{ particulars: "", amount: 0, sort_order: 0 }]);
  const [paymentItems, setPaymentItems] = useState<LineItem[]>([{ particulars: "", amount: 0, sort_order: 0 }]);
  const [advanceItems, setAdvanceItems] = useState<LineItem[]>([{ particulars: "", amount: 0, sort_order: 0 }]);

  const [filterDate, setFilterDate] = useState<Date>(new Date());

  // Admin-only access
  useEffect(() => {
    if (authLoading || roleLoading) return;
    if (!user) { navigate("/auth"); return; }
    if (!isAdmin) { navigate("/notes"); return; }
  }, [authLoading, roleLoading, user, isAdmin, navigate]);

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
    enabled: !!user && isAdmin,
  });

  // Fetch profile names for creators/editors
  const userIds = [...new Set(entries.flatMap(e => [e.created_by, e.updated_by]).filter(Boolean))] as string[];
  const { data: profilesMap = {} } = useQuery({
    queryKey: ["fund-flow-profiles", userIds.join(",")],
    queryFn: async () => {
      if (userIds.length === 0) return {};
      const { data, error } = await supabase
        .from("profiles")
        .select("id, name")
        .in("id", userIds);
      if (error) throw error;
      const map: Record<string, string> = {};
      (data || []).forEach(p => { map[p.id] = p.name; });
      return map;
    },
    enabled: userIds.length > 0,
  });

  // Fetch ALL items for dashboard (advance summary + sector charts)
  const { data: allMonthItems = [] } = useQuery({
    queryKey: ["fund-flow-all-items", format(filterDate, "yyyy-MM")],
    queryFn: async () => {
      if (entries.length === 0) return [];
      const entryIds = entries.map((e) => e.id);
      const { data, error } = await supabase
        .from("fund_flow_items")
        .select("*")
        .in("entry_id", entryIds);
      if (error) throw error;
      return data as FundFlowItem[];
    },
    enabled: !!user && isAdmin && entries.length > 0,
  });

  // Fetch previous month entries for comparison
  const prevMonth = new Date(filterDate.getFullYear(), filterDate.getMonth() - 1, 1);
  const { data: prevMonthEntries = [] } = useQuery({
    queryKey: ["fund-flow-prev-month", format(prevMonth, "yyyy-MM")],
    queryFn: async () => {
      const start = format(new Date(prevMonth.getFullYear(), prevMonth.getMonth(), 1), "yyyy-MM-dd");
      const end = format(new Date(prevMonth.getFullYear(), prevMonth.getMonth() + 1, 0), "yyyy-MM-dd");
      const { data, error } = await supabase
        .from("fund_flow_entries")
        .select("total_received, total_payment, total_advance, closing_cash_in_hand")
        .gte("entry_date", start)
        .lte("entry_date", end);
      if (error) throw error;
      return data as Pick<FundFlowEntry, "total_received" | "total_payment" | "total_advance" | "closing_cash_in_hand">[];
    },
    enabled: !!user && isAdmin,
  });

  // Fetch yearly summary entries (all months of selected year)
  const { data: yearlyEntries = [] } = useQuery({
    queryKey: ["fund-flow-yearly", yearlyYear],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fund_flow_entries")
        .select("entry_date, total_received, total_payment, total_advance, closing_cash_in_hand")
        .gte("entry_date", `${yearlyYear}-01-01`)
        .lte("entry_date", `${yearlyYear}-12-31`);
      if (error) throw error;
      return data as Pick<FundFlowEntry, "entry_date" | "total_received" | "total_payment" | "total_advance" | "closing_cash_in_hand">[];
    },
    enabled: !!user && isAdmin,
  });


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
      queryClient.invalidateQueries({ queryKey: ["fund-flow-all-items"] });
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
      queryClient.invalidateQueries({ queryKey: ["fund-flow-all-items"] });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async () => {
      if (!editEntry) return;
      const editedDate = format(editDate, "yyyy-MM-dd");

      // 1. Update the current entry
      const { error: entryError } = await supabase
        .from("fund_flow_entries")
        .update({
          entry_date: editedDate,
          opening_balance: editOb,
          closing_balance: editClosingBalance,
          total_received: editTotalReceived,
          total_payment: editTotalPayment,
          total_advance: editTotalAdvance,
          closing_cash_in_hand: editClosingCashInHand,
          updated_at: new Date().toISOString(),
          updated_by: user?.id || null,
        })
        .eq("id", editEntry.id);
      if (entryError) throw entryError;

      // 2. Update items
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

      // 3. Cascade: update all subsequent entries' opening_balance chain
      const { data: subsequentEntries, error: fetchErr } = await supabase
        .from("fund_flow_entries")
        .select("id, entry_date, opening_balance, total_received, total_payment, total_advance")
        .gt("entry_date", editedDate)
        .order("entry_date", { ascending: true });
      if (fetchErr) throw fetchErr;

      if (subsequentEntries && subsequentEntries.length > 0) {
        let prevClosing = editClosingBalance;
        for (const entry of subsequentEntries) {
          const newOpening = prevClosing;
          const newClosing = newOpening + Number(entry.total_received) - Number(entry.total_payment);
          const newCashInHand = newClosing - Number(entry.total_advance);
          const { error: updateErr } = await supabase
            .from("fund_flow_entries")
            .update({
              opening_balance: newOpening,
              closing_balance: newClosing,
              closing_cash_in_hand: newCashInHand,
              updated_at: new Date().toISOString(),
            })
            .eq("id", entry.id);
          if (updateErr) throw updateErr;
          prevClosing = newClosing;
        }
      }
    },
    onSuccess: () => {
      toast({ title: "✅ আপডেট হয়েছে (পরবর্তী এন্ট্রিগুলোও আপডেট হয়েছে)" });
      queryClient.invalidateQueries({ queryKey: ["fund-flow-entries"] });
      queryClient.invalidateQueries({ queryKey: ["fund-flow-items"] });
      queryClient.invalidateQueries({ queryKey: ["fund-flow-items-edit"] });
      queryClient.invalidateQueries({ queryKey: ["fund-flow-all-items"] });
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

  // Auto-fill opening balance from latest entry's closing balance (NOT cash_in_hand)
  const autoFillOpeningBalance = () => {
    const sortedEntries = [...entries].sort((a, b) => b.entry_date.localeCompare(a.entry_date));
    const latest = sortedEntries[0];
    if (latest) {
      setOpeningBalance(String(Number(latest.closing_balance)));
    } else {
      setOpeningBalance("0");
    }
  };

  // CSV Export
  const exportCSV = () => {
    if (entries.length === 0) {
      toast({ title: "এক্সপোর্ট করার মতো ডাটা নেই", variant: "destructive" });
      return;
    }
    const rows: string[][] = [
      ["তারিখ", "ওপেনিং ব্যালেন্স", "মোট আয়", "মোট ব্যয়", "মোট অ্যাডভান্স", "ক্লোজিং ব্যালেন্স", "ক্লোজিং ক্যাশ ইন হ্যান্ড"],
    ];
    const sortedForCSV = [...entries].sort((a, b) => a.entry_date.localeCompare(b.entry_date));
    sortedForCSV.forEach((e) => {
      rows.push([
        format(new Date(e.entry_date + "T00:00:00"), "dd/MM/yyyy"),
        String(Number(e.opening_balance).toFixed(2)),
        String(Number(e.total_received).toFixed(2)),
        String(Number(e.total_payment).toFixed(2)),
        String(Number(e.total_advance).toFixed(2)),
        String(Number(e.closing_balance).toFixed(2)),
        String(Number(e.closing_cash_in_hand).toFixed(2)),
      ]);
    });
    // Items breakdown as additional rows
    rows.push([], ["--- আইটেম বিবরণ ---"], ["তারিখ", "ধরন", "বিবরণ", "পরিমাণ"]);
    allMonthItems.forEach((item) => {
      const entry = entries.find((e) => e.id === item.entry_id);
      if (entry) {
        rows.push([
          format(new Date(entry.entry_date + "T00:00:00"), "dd/MM/yyyy"),
          item.item_type === "received" ? "আয়" : item.item_type === "payment" ? "ব্যয়" : "অ্যাডভান্স",
          item.particulars,
          String(Number(item.amount).toFixed(2)),
        ]);
      }
    });

    const csvContent = "\uFEFF" + rows.map((r) => r.map((c) => `"${c}"`).join(",")).join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `fund-flow-${format(filterDate, "yyyy-MM")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: "✅ CSV ডাউনলোড হয়েছে" });
  };

  // Monthly PDF Report — all entries for the selected month
  const exportMonthlyPDF = () => {
    if (entries.length === 0) {
      toast({ title: "কোনো এন্ট্রি নেই", variant: "destructive" });
      return;
    }

    const monthLabel = format(filterDate, "MMMM yyyy");
    const printedAt = format(new Date(), "dd/MM/yyyy HH:mm");
    const sortedEntries = [...entries].sort((a, b) => a.entry_date.localeCompare(b.entry_date));

    const monthlyTotalReceived = sortedEntries.reduce((s, e) => s + Number(e.total_received), 0);
    const monthlyTotalPayment = sortedEntries.reduce((s, e) => s + Number(e.total_payment), 0);
    const monthlyTotalAdvance = sortedEntries.reduce((s, e) => s + Number(e.total_advance), 0);
    const lastEntry = sortedEntries[sortedEntries.length - 1];

    // Build entry rows HTML
    let entryRowsHtml = "";
    sortedEntries.forEach((entry, eIdx) => {
      const entryItems = allMonthItems.filter((i) => i.entry_id === entry.id);
      const received = entryItems.filter((i) => i.item_type === "received");
      const payments = entryItems.filter((i) => i.item_type === "payment");
      const advances = entryItems.filter((i) => i.item_type === "advance");
      const entryDate = format(new Date(entry.entry_date + "T00:00:00"), "dd/MM/yyyy");
      const net = Number(entry.total_received) - Number(entry.total_payment);
      const netColor = net >= 0 ? "#15803d" : "#dc2626";
      const netSign = net >= 0 ? "+" : "";

      entryRowsHtml += `
        <div class="entry-block ${eIdx > 0 ? "page-break-before" : ""}">
          <div class="entry-header">
            <div class="entry-date-badge">${entryDate}</div>
            <div class="entry-net" style="color:${netColor}">নেট: ${netSign}৳${net.toFixed(2)}</div>
          </div>
          <table>
            <thead><tr class="th-row"><th style="text-align:left">বিবরণ</th><th style="text-align:right;width:140px">পরিমাণ (৳)</th></tr></thead>
            <tbody>
              <tr class="opening-row"><td><strong>ওপেনিং ব্যালেন্স</strong></td><td class="amount"><strong>${Number(entry.opening_balance).toFixed(2)}</strong></td></tr>
              ${received.length > 0 ? `<tr class="section-received"><td colspan="2">▶ আয় (Received)</td></tr>` : ""}
              ${received.map((i) => `<tr class="item-row"><td>${i.particulars}</td><td class="amount">${Number(i.amount).toFixed(2)}</td></tr>`).join("")}
              ${received.length > 0 ? `<tr class="total-row"><td>মোট আয়</td><td class="amount" style="color:#15803d">${Number(entry.total_received).toFixed(2)}</td></tr>` : ""}
              <tr class="subtotal-row"><td><strong>মোট ক্যাশ</strong></td><td class="amount"><strong>${(Number(entry.opening_balance) + Number(entry.total_received)).toFixed(2)}</strong></td></tr>
              <tr class="spacer"><td colspan="2"></td></tr>
              ${payments.length > 0 ? `<tr class="section-payment"><td colspan="2">▶ ব্যয় (Payment)</td></tr>` : ""}
              ${payments.map((i) => `<tr class="item-row"><td>${i.particulars}</td><td class="amount">${Number(i.amount).toFixed(2)}</td></tr>`).join("")}
              ${payments.length > 0 ? `<tr class="total-row"><td>মোট ব্যয়</td><td class="amount" style="color:#be123c">${Number(entry.total_payment).toFixed(2)}</td></tr>` : ""}
              <tr class="subtotal-row"><td><strong>ক্লোজিং ব্যালেন্স</strong></td><td class="amount ${Number(entry.closing_balance) < 0 ? "negative" : ""}"><strong>${Number(entry.closing_balance).toFixed(2)}</strong></td></tr>
              <tr class="spacer"><td colspan="2"></td></tr>
              ${advances.length > 0 ? `<tr class="section-advance"><td colspan="2">▶ অ্যাডভান্স / IOU</td></tr>` : ""}
              ${advances.map((i) => `<tr class="item-row"><td>${i.particulars}</td><td class="amount">${Number(i.amount).toFixed(2)}</td></tr>`).join("")}
              ${advances.length > 0 ? `<tr class="total-row"><td>মোট অ্যাডভান্স</td><td class="amount" style="color:#b45309">${Number(entry.total_advance).toFixed(2)}</td></tr>` : ""}
            </tbody>
          </table>
          <div class="closing-box">
            <div class="closing-box-label">💵 ক্লোজিং ক্যাশ ইন হ্যান্ড</div>
            <div class="closing-box-value ${Number(entry.closing_cash_in_hand) < 0 ? "negative" : ""}">৳ ${Number(entry.closing_cash_in_hand).toFixed(2)}</div>
          </div>
        </div>
      `;
    });

    const printWindow = window.open("", "_blank");
    if (!printWindow) { toast({ title: "পপআপ ব্লক করা আছে", variant: "destructive" }); return; }

    printWindow.document.write(`<!DOCTYPE html><html><head>
      <title>মাসিক ফান্ড ফ্লো রিপোর্ট — ${monthLabel}</title>
      <style>
        @page { size: A4; margin: 20mm 16mm 18mm 16mm; }
        * { margin:0; padding:0; box-sizing:border-box; }
        body { font-family:'Segoe UI',Arial,sans-serif; color:#1a1a2e; font-size:12px; background:#fff; }

        /* Running header & footer on every page */
        .running-header { position:fixed; top:0; left:0; right:0; height:14mm; display:flex; align-items:center; justify-content:space-between; padding:0 2mm; border-bottom:2px solid #4f46e5; background:#fff; z-index:100; }
        .running-header .rh-company { font-size:13px; font-weight:800; color:#4f46e5; }
        .running-header .rh-report { font-size:10px; color:#6b7280; }
        .running-footer { position:fixed; bottom:0; left:0; right:0; height:10mm; display:flex; align-items:center; justify-content:space-between; padding:0 2mm; border-top:1px solid #e5e7eb; background:#fff; font-size:8px; color:#9ca3af; z-index:100; }
        .content-body { margin-top:2mm; }

        /* Header */
        .pdf-header { display:flex; align-items:center; justify-content:space-between; padding-bottom:12px; border-bottom:3px solid #4f46e5; margin-bottom:16px; }
        .pdf-logo { width:44px; height:44px; object-fit:contain; }
        .pdf-company-name { font-size:18px; font-weight:800; color:#4f46e5; }
        .pdf-company-sub { font-size:10px; color:#6b7280; margin-top:2px; }
        .pdf-title { font-size:14px; font-weight:700; color:#1a1a2e; }
        .pdf-date { font-size:10px; color:#6b7280; margin-top:2px; }
        .pdf-badge { display:inline-block; background:#4f46e5; color:#fff; font-size:10px; font-weight:600; padding:2px 10px; border-radius:20px; margin-top:4px; }

        /* Monthly Summary Box */
        .monthly-summary { background:linear-gradient(135deg,#eef2ff,#f5f3ff); border:2px solid #4f46e5; border-radius:10px; padding:14px 18px; margin-bottom:20px; display:grid; grid-template-columns:repeat(4,1fr); gap:12px; text-align:center; }
        .sum-item-label { font-size:10px; color:#6b7280; margin-bottom:4px; }
        .sum-item-value { font-size:16px; font-weight:800; }
        .sum-received { color:#15803d; }
        .sum-payment { color:#be123c; }
        .sum-advance { color:#b45309; }
        .sum-cash { color:#4f46e5; }

        /* Entry block */
        .entry-block { margin-bottom:24px; }
        .entry-header { display:flex; align-items:center; justify-content:space-between; margin-bottom:8px; }
        .entry-date-badge { background:#4f46e5; color:#fff; font-size:11px; font-weight:700; padding:3px 12px; border-radius:20px; }
        .entry-net { font-size:12px; font-weight:700; }
        .page-break-before { page-break-before:always; break-before:page; }

        /* Table */
        table { width:100%; border-collapse:collapse; margin-bottom:10px; }
        th { padding:7px 10px; font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.5px; }
        td { padding:5px 10px; font-size:11px; border-bottom:1px solid #f0f0f0; }
        .amount { text-align:right; font-variant-numeric:tabular-nums; }
        .th-row { background:#f1f0ff; }
        .th-row th:first-child { border-radius:6px 0 0 6px; }
        .th-row th:last-child { border-radius:0 6px 6px 0; }
        .section-received { background:#f0fdf4; }
        .section-received td { font-weight:700; color:#15803d; padding:6px 10px; }
        .section-payment { background:#fff1f2; }
        .section-payment td { font-weight:700; color:#be123c; padding:6px 10px; }
        .section-advance { background:#fffbeb; }
        .section-advance td { font-weight:700; color:#b45309; padding:6px 10px; }
        .item-row td { color:#374151; }
        .item-row td:first-child { padding-left:22px; color:#4b5563; }
        .total-row { background:#f9fafb; }
        .total-row td { font-weight:700; }
        .subtotal-row { background:#eef2ff; }
        .subtotal-row td { font-weight:700; color:#4f46e5; }
        .opening-row td { font-weight:600; color:#374151; }
        .negative { color:#dc2626 !important; }
        .spacer td { padding:3px; border-bottom:none; }

        /* Closing box */
        .closing-box { border:2px solid #4f46e5; border-radius:8px; padding:10px 16px; margin:10px 0; background:linear-gradient(135deg,#eef2ff,#f5f3ff); display:flex; justify-content:space-between; align-items:center; }
        .closing-box-label { font-size:12px; font-weight:700; color:#3730a3; }
        .closing-box-value { font-size:18px; font-weight:800; color:#4f46e5; }
        .closing-box-value.negative { color:#dc2626; }

        /* Summary footer */
        .monthly-final { border-top:3px solid #4f46e5; margin-top:24px; padding-top:16px; }
        .monthly-final-title { font-size:14px; font-weight:800; color:#4f46e5; margin-bottom:12px; }
        .monthly-final-grid { display:grid; grid-template-columns:repeat(2,1fr); gap:10px; margin-bottom:16px; }
        .mf-item { background:#f9fafb; border-radius:8px; padding:10px 14px; display:flex; justify-content:space-between; align-items:center; }
        .mf-label { font-size:11px; color:#6b7280; }
        .mf-value { font-size:14px; font-weight:800; }

        /* Signature */
        .signature-block { display:flex; justify-content:space-between; margin-top:24px; padding-top:10px; border-top:1px dashed #d1d5db; }
        .signature-item { text-align:center; width:28%; }
        .signature-line { border-top:1px solid #6b7280; padding-top:6px; font-size:10px; color:#6b7280; margin-top:40px; }
        .pdf-footer { text-align:center; color:#9ca3af; font-size:9px; margin-top:16px; border-top:1px solid #f0f0f0; padding-top:8px; }
      </style>
    </head><body>
      <!-- Running Header on every page -->
      <div class="running-header">
        <span class="rh-company">Quick-Shop · Fund Flow</span>
        <span class="rh-report">মাসিক রিপোর্ট — ${monthLabel} · মুদ্রণ: ${printedAt}</span>
      </div>
      <!-- Running Footer on every page -->
      <div class="running-footer">
        <span>Quick-shopbd.com Fund Flow System</span>
        <span>${monthLabel} · মুদ্রণ: ${printedAt}</span>
      </div>

      <div class="content-body">
      <!-- Report Header -->
      <div class="pdf-header">
        <div style="display:flex;align-items:center;gap:12px">
          <div class="pdf-company-name">Quick-Shop</div>
          <div class="pdf-company-sub">Fund Flow Management System</div>
        </div>
        <div style="text-align:right">
          <div class="pdf-title">মাসিক ফান্ড ফ্লো রিপোর্ট</div>
          <div class="pdf-date">মাস: ${monthLabel}</div>
          <div class="pdf-date">মুদ্রণ: ${printedAt}</div>
          <span class="pdf-badge">Monthly Report · ${sortedEntries.length} দিন</span>
        </div>
      </div>

      <!-- Monthly Summary -->
      <div class="monthly-summary">
        <div>
          <div class="sum-item-label">মোট আয়</div>
          <div class="sum-item-value sum-received">৳${monthlyTotalReceived.toFixed(2)}</div>
        </div>
        <div>
          <div class="sum-item-label">মোট ব্যয়</div>
          <div class="sum-item-value sum-payment">৳${monthlyTotalPayment.toFixed(2)}</div>
        </div>
        <div>
          <div class="sum-item-label">মোট অ্যাডভান্স</div>
          <div class="sum-item-value sum-advance">৳${monthlyTotalAdvance.toFixed(2)}</div>
        </div>
        <div>
          <div class="sum-item-label">মাসিক নেট মুনাফা</div>
          <div class="sum-item-value sum-cash">৳${(monthlyTotalReceived - monthlyTotalPayment).toFixed(2)}</div>
        </div>
      </div>

      <!-- All Entries -->
      ${entryRowsHtml}

      <!-- Monthly Final Summary -->
      <div class="monthly-final">
        <div class="monthly-final-title">📊 মাসিক চূড়ান্ত সারসংক্ষেপ</div>
        <div class="monthly-final-grid">
          <div class="mf-item"><span class="mf-label">মোট আয়</span><span class="mf-value" style="color:#15803d">৳${monthlyTotalReceived.toFixed(2)}</span></div>
          <div class="mf-item"><span class="mf-label">মোট ব্যয়</span><span class="mf-value" style="color:#be123c">৳${monthlyTotalPayment.toFixed(2)}</span></div>
          <div class="mf-item"><span class="mf-label">মোট অ্যাডভান্স/IOU</span><span class="mf-value" style="color:#b45309">৳${monthlyTotalAdvance.toFixed(2)}</span></div>
          <div class="mf-item"><span class="mf-label">নেট মুনাফা</span><span class="mf-value" style="color:#4f46e5">৳${(monthlyTotalReceived - monthlyTotalPayment).toFixed(2)}</span></div>
        </div>
        ${lastEntry ? `<div class="closing-box"><div class="closing-box-label">💵 মাসিক ক্লোজিং ক্যাশ ইন হ্যান্ড</div><div class="closing-box-value ${Number(lastEntry.closing_cash_in_hand) < 0 ? "negative" : ""}">৳ ${Number(lastEntry.closing_cash_in_hand).toFixed(2)}</div></div>` : ""}
      </div>

      <!-- Signatures -->
      <div class="signature-block">
        <div class="signature-item"><div class="signature-line">Checked by</div></div>
        <div class="signature-item"><div class="signature-line">Prepared by</div></div>
        <div class="signature-item"><div class="signature-line">Approved by</div></div>
      </div>
      </div><!-- end content-body -->
    </body></html>`);

    printWindow.document.close();
    setTimeout(() => {
      printWindow.print();
      printWindow.close();
    }, 400);
  };

  // Professional print with beautiful PDF layout
  const handlePrint = () => {
    if (!printRef.current || !viewEntry) return;
    const printContent = printRef.current.innerHTML;
    const printWindow = window.open("", "_blank");
    if (!printWindow) return;
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Daily Fund Flow — ${format(new Date(viewEntry.entry_date + "T00:00:00"), "dd MMMM yyyy")}</title>
        <style>
          @page { size: A4; margin: 15mm 20mm; }
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body { font-family: 'Segoe UI', Arial, sans-serif; color: #1a1a2e; font-size: 12px; background: #fff; }

          /* Header */
          .pdf-header { display: flex; align-items: center; justify-content: space-between; padding-bottom: 14px; border-bottom: 3px solid #4f46e5; margin-bottom: 18px; }
          .pdf-header-left { display: flex; align-items: center; gap: 14px; }
          .pdf-logo { width: 48px; height: 48px; object-fit: contain; }
          .pdf-company-name { font-size: 20px; font-weight: 800; color: #4f46e5; letter-spacing: -0.5px; }
          .pdf-company-sub { font-size: 11px; color: #6b7280; margin-top: 2px; }
          .pdf-header-right { text-align: right; }
          .pdf-title { font-size: 15px; font-weight: 700; color: #1a1a2e; }
          .pdf-date { font-size: 11px; color: #6b7280; margin-top: 3px; }
          .pdf-badge { display: inline-block; background: #4f46e5; color: white; font-size: 10px; font-weight: 600; padding: 2px 10px; border-radius: 20px; margin-top: 5px; }

          /* Table */
          table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
          th { padding: 8px 10px; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; }
          td { padding: 6px 10px; font-size: 12px; border-bottom: 1px solid #f0f0f0; }
          .amount { text-align: right; font-variant-numeric: tabular-nums; }
          .th-row { background: #f1f0ff; }
          .th-row th:first-child { border-radius: 6px 0 0 6px; }
          .th-row th:last-child { border-radius: 0 6px 6px 0; }

          /* Section headers */
          .section-received { background: #f0fdf4; }
          .section-received td { font-weight: 700; color: #15803d; padding: 7px 10px; font-size: 11.5px; }
          .section-payment { background: #fff1f2; }
          .section-payment td { font-weight: 700; color: #be123c; padding: 7px 10px; font-size: 11.5px; }
          .section-advance { background: #fffbeb; }
          .section-advance td { font-weight: 700; color: #b45309; padding: 7px 10px; font-size: 11.5px; }

          /* Row types */
          .item-row td { color: #374151; }
          .item-row td:first-child { padding-left: 24px; color: #4b5563; }
          .total-row { background: #f9fafb; }
          .total-row td { font-weight: 700; font-size: 12px; }
          .subtotal-row { background: #eef2ff; }
          .subtotal-row td { font-weight: 700; color: #4f46e5; }
          .opening-row td { font-weight: 600; color: #374151; }
          .negative { color: #dc2626 !important; }
          .spacer td { padding: 4px; border-bottom: none; }

          /* Closing cash box */
          .closing-box { border: 2.5px solid #4f46e5; border-radius: 10px; padding: 14px 18px; margin: 18px 0 14px; background: linear-gradient(135deg, #eef2ff 0%, #f5f3ff 100%); display: flex; justify-content: space-between; align-items: center; }
          .closing-box-label { font-size: 14px; font-weight: 700; color: #3730a3; }
          .closing-box-value { font-size: 22px; font-weight: 800; color: #4f46e5; }
          .closing-box-value.negative { color: #dc2626; }

          /* Signatures */
          .signature-block { display: flex; justify-content: space-between; margin-top: 40px; padding-top: 12px; border-top: 1px solid #e5e7eb; }
          .signature-item { text-align: center; min-width: 140px; }
          .signature-line { border-top: 1.5px solid #374151; padding-top: 6px; margin-top: 36px; font-size: 11px; font-weight: 600; color: #374151; }

          /* Footer */
          .pdf-footer { text-align: center; margin-top: 24px; font-size: 10px; color: #9ca3af; padding-top: 10px; border-top: 1px dashed #e5e7eb; }

          @media print {
            body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          }
        </style>
      </head>
      <body>${printContent}</body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => printWindow.print(), 400);
  };

  if (authLoading || roleLoading) return (
    <div className="min-h-screen mesh-bg flex items-center justify-center">
      <p className="text-muted-foreground">লোড হচ্ছে...</p>
    </div>
  );
  if (!user || !isAdmin) return null;

  const fmtTk = (v: number) => v.toLocaleString("bn-BD", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtNum = (v: number) => v.toLocaleString("bn-BD");

  // Dashboard computed values
  const latestEntry = [...entries].sort((a, b) => b.entry_date.localeCompare(a.entry_date))[0];
  const monthTotalReceived = entries.reduce((s, e) => s + Number(e.total_received), 0);
  const monthTotalPayment = entries.reduce((s, e) => s + Number(e.total_payment), 0);
  const monthTotalAdvance = entries.reduce((s, e) => s + Number(e.total_advance), 0);
  const netPosition = monthTotalReceived - monthTotalPayment;
  const latestCash = latestEntry ? Number(latestEntry.closing_cash_in_hand) : 0;
  const latestBalance = latestEntry ? Number(latestEntry.closing_balance) : 0;

  // Previous month computed values for comparison
  const prevMonthReceived = prevMonthEntries.reduce((s, e) => s + Number(e.total_received), 0);
  const prevMonthPayment = prevMonthEntries.reduce((s, e) => s + Number(e.total_payment), 0);
  const prevMonthAdvance = prevMonthEntries.reduce((s, e) => s + Number(e.total_advance), 0);
  const hasPrevData = prevMonthEntries.length > 0;

  const calcChange = (curr: number, prev: number) => {
    if (prev === 0) return curr > 0 ? 100 : 0;
    return Math.round(((curr - prev) / prev) * 100);
  };
  const receivedChange = calcChange(monthTotalReceived, prevMonthReceived);
  const paymentChange = calcChange(monthTotalPayment, prevMonthPayment);
  const advanceChange = calcChange(monthTotalAdvance, prevMonthAdvance);

  // Advance summary grouped by particulars
  const advanceSummary = allMonthItems
    .filter((i) => i.item_type === "advance" && i.particulars.trim())
    .reduce((acc, curr) => {
      acc[curr.particulars] = (acc[curr.particulars] || 0) + Number(curr.amount);
      return acc;
    }, {} as Record<string, number>);
  const advanceSummaryList = Object.entries(advanceSummary)
    .map(([name, total]) => ({ name, total }))
    .sort((a, b) => b.total - a.total);

  // Sector bar chart data
  const receivedByParticulars = allMonthItems
    .filter((i) => i.item_type === "received" && i.particulars.trim())
    .reduce((acc, curr) => {
      acc[curr.particulars] = (acc[curr.particulars] || 0) + Number(curr.amount);
      return acc;
    }, {} as Record<string, number>);
  const paymentByParticulars = allMonthItems
    .filter((i) => i.item_type === "payment" && i.particulars.trim())
    .reduce((acc, curr) => {
      acc[curr.particulars] = (acc[curr.particulars] || 0) + Number(curr.amount);
      return acc;
    }, {} as Record<string, number>);

  const receivedChartData = Object.entries(receivedByParticulars)
    .map(([name, amount]) => ({ name: name.length > 12 ? name.slice(0, 12) + "…" : name, fullName: name, amount }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 8);

  const paymentChartData = Object.entries(paymentByParticulars)
    .map(([name, amount]) => ({ name: name.length > 12 ? name.slice(0, 12) + "…" : name, fullName: name, amount }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 8);

  // Line chart data
  const lineChartData = [...entries]
    .sort((a, b) => a.entry_date.localeCompare(b.entry_date))
    .map((e) => ({
      day: format(new Date(e.entry_date + "T00:00:00"), "d MMM"),
      আয়: Number(e.total_received),
      ব্যয়: Number(e.total_payment),
      "ক্যাশ ইন হ্যান্ড": Number(e.closing_cash_in_hand),
    }));

  // Yearly bar chart data — group entries by month
  const MONTHS_BN = ["জানু", "ফেব্রু", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টে", "অক্টো", "নভে", "ডিসে"];
  const yearlyChartData = MONTHS_BN.map((monthBn, idx) => {
    const monthEntries = yearlyEntries.filter((e) => {
      const d = new Date(e.entry_date + "T00:00:00");
      return d.getMonth() === idx;
    });
    return {
      month: monthBn,
      আয়: monthEntries.reduce((s, e) => s + Number(e.total_received), 0),
      ব্যয়: monthEntries.reduce((s, e) => s + Number(e.total_payment), 0),
      "ক্যাশ ইন হ্যান্ড": monthEntries.length > 0
        ? Number(monthEntries[monthEntries.length - 1].closing_cash_in_hand)
        : 0,
      hasData: monthEntries.length > 0,
    };
  });
  const yearlyTotal = {
    received: yearlyEntries.reduce((s, e) => s + Number(e.total_received), 0),
    payment: yearlyEntries.reduce((s, e) => s + Number(e.total_payment), 0),
    advance: yearlyEntries.reduce((s, e) => s + Number(e.total_advance), 0),
  };

  const ItemSection = ({ title, items, type, icon, isEdit }: { title: string; items: LineItem[]; type: "received" | "payment" | "advance"; icon: React.ReactNode; isEdit?: boolean }) => {
    const addFn = isEdit ? addEditItem : addItem;
    const updateFn = isEdit ? updateEditItem : updateItem;
    const removeFn = isEdit ? removeEditItem : removeItem;
    const total = isEdit
      ? (type === "received" ? editTotalReceived : type === "payment" ? editTotalPayment : editTotalAdvance)
      : (type === "received" ? totalReceived : type === "payment" ? totalPayment : totalAdvance);
    const templateKey = type as keyof typeof TEMPLATES;
    const activeTemplate = showTemplates === type;
    const customList = customTemplates[type] || [];

    const applyTemplate = (tmpl: string) => {
      const setter = isEdit
        ? (type === "received" ? setEditReceivedItems : type === "payment" ? setEditPaymentItems : setEditAdvanceItems)
        : (type === "received" ? setReceivedItems : type === "payment" ? setPaymentItems : setAdvanceItems);
      setter((prev) => {
        const emptyIdx = prev.findIndex((i) => !i.particulars.trim());
        if (emptyIdx >= 0) return prev.map((item, i) => i === emptyIdx ? { ...item, particulars: tmpl } : item);
        return [...prev, { particulars: tmpl, amount: 0, sort_order: prev.length }];
      });
      setShowTemplates(null);
    };

    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-semibold flex items-center gap-2 text-foreground">{icon} {title}</h4>
          <div className="flex items-center gap-1">
            {(
              <Button size="sm" variant="ghost" className="gap-1 text-xs text-muted-foreground" onClick={() => { setShowTemplates(activeTemplate ? null : type); setTemplateAddingFor(null); setNewTemplateName(""); }}>
                <Zap className="h-3 w-3" /> টেমপ্লেট
              </Button>
            )}
            <Button size="sm" variant="outline" className="gap-1 text-xs" onClick={() => addFn(type)}><Plus className="h-3 w-3" /> যোগ করুন</Button>
          </div>
        </div>
        {/* Quick template chips */}
        {activeTemplate && (
          <div className="space-y-2 p-3 rounded-lg bg-muted/30 border border-white/20">
            {/* Custom templates */}
            {customList.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {customList.map((tmpl) => (
                  <div key={tmpl} className="flex items-center gap-0.5">
                    <button
                      type="button"
                      className="text-xs px-2.5 py-1 rounded-l-full bg-primary/10 border border-primary/20 text-primary hover:bg-primary/20 transition-colors font-medium"
                      onClick={() => applyTemplate(tmpl)}
                    >
                      {tmpl}
                    </button>
                    <button
                      type="button"
                      className="text-[10px] px-1.5 py-1 rounded-r-full bg-destructive/10 border border-destructive/20 text-destructive hover:bg-destructive/20 transition-colors"
                      title="মুছুন"
                      onClick={() => removeCustomTemplate(type, tmpl)}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}

            {customList.length === 0 && (
              <p className="text-xs text-muted-foreground text-center py-1">কোনো টেমপ্লেট নেই। নিচে থেকে যোগ করুন।</p>
            )}

            {/* Add new custom template */}
            {templateAddingFor === type ? (
              <div className="flex gap-2 pt-1">
                <Input
                  autoFocus
                  placeholder="নতুন নাম লিখুন..."
                  value={newTemplateName}
                  onChange={(e) => setNewTemplateName(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") saveCustomTemplate(type, newTemplateName); if (e.key === "Escape") { setTemplateAddingFor(null); setNewTemplateName(""); } }}
                  className="h-7 text-xs bg-white/50 border-white/40 flex-1"
                />
                <Button size="sm" className="h-7 text-xs px-3" onClick={() => saveCustomTemplate(type, newTemplateName)}>সেভ</Button>
                <Button size="sm" variant="ghost" className="h-7 text-xs px-2" onClick={() => { setTemplateAddingFor(null); setNewTemplateName(""); }}>বাতিল</Button>
              </div>
            ) : (
              <button
                type="button"
                className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors pt-0.5"
                onClick={() => setTemplateAddingFor(type)}
              >
                <Plus className="h-3 w-3" /> কাস্টম টেমপ্লেট যোগ করুন
              </button>
            )}
          </div>
        )}
        {items.map((item, idx) => (
          <div key={idx} className="flex gap-2 items-center">
            <Input placeholder="বিবরণ" value={item.particulars} onChange={(e) => updateFn(type, idx, "particulars", e.target.value)} className="flex-1 bg-white/50 border-white/40" />
            <Input type="number" placeholder="টাকা" value={item.amount || ""} onChange={(e) => updateFn(type, idx, "amount", e.target.value)} className="w-28 bg-white/50 border-white/40" />
            {items.length > 1 && <Button size="icon" variant="ghost" onClick={() => removeFn(type, idx)} className="h-8 w-8 text-destructive"><Trash2 className="h-3.5 w-3.5" /></Button>}
          </div>
        ))}
        <div className="text-right text-sm font-bold text-foreground">
          মোট: ৳{total.toLocaleString("bn-BD")}
        </div>
      </div>
    );
  };

  // Professional Printable Content
  const PrintableContent = () => {
    if (!viewEntry) return null;
    const received = viewItems.filter((i) => i.item_type === "received");
    const payments = viewItems.filter((i) => i.item_type === "payment");
    const advances = viewItems.filter((i) => i.item_type === "advance");
    const vOb = Number(viewEntry.opening_balance);
    const totalRcv = Number(viewEntry.total_received);
    const totalPay = Number(viewEntry.total_payment);
    const totalAdv = Number(viewEntry.total_advance);
    const closBal = Number(viewEntry.closing_balance);
    const closCash = Number(viewEntry.closing_cash_in_hand);
    const entryDateFmt = format(new Date(viewEntry.entry_date + "T00:00:00"), "dd MMMM yyyy");
    const printedAt = format(new Date(), "dd/MM/yyyy HH:mm");

    return (
      <div ref={printRef}>
        {/* Header */}
        <div className="pdf-header">
          <div className="pdf-header-left">
            <img src={logo} className="pdf-logo" alt="logo" />
            <div>
              <div className="pdf-company-name">Quick-shopbd.com</div>
              <div className="pdf-company-sub">Daily Fund Flow Statement</div>
            </div>
          </div>
          <div className="pdf-header-right">
            <div className="pdf-title">ফান্ড ফ্লো বিবরণী</div>
            <div className="pdf-date">তারিখ: {entryDateFmt}</div>
            <div className="pdf-date">মুদ্রণ: {printedAt}</div>
            <div><span className="pdf-badge">Admin Copy</span></div>
          </div>
        </div>

        {/* Main table */}
        <table>
          <thead>
            <tr className="th-row">
              <th style={{ textAlign: "left" }}>বিবরণ (Particulars)</th>
              <th style={{ textAlign: "right", width: "160px" }}>পরিমাণ (Tk.)</th>
            </tr>
          </thead>
          <tbody>
            <tr className="opening-row">
              <td><strong>ওপেনিং ব্যালেন্স (Opening Balance)</strong></td>
              <td className={`amount ${vOb < 0 ? "negative" : ""}`}><strong>{vOb.toFixed(2)}</strong></td>
            </tr>

            {/* Received */}
            <tr className="section-received"><td colSpan={2}>▶ আয় (Received)</td></tr>
            {received.map((item, i) => (
              <tr key={i} className="item-row">
                <td>{item.particulars}</td>
                <td className="amount">{Number(item.amount).toFixed(2)}</td>
              </tr>
            ))}
            <tr className="total-row">
              <td>মোট আয় (Total Received)</td>
              <td className="amount" style={{ color: "#15803d" }}>{totalRcv.toFixed(2)}</td>
            </tr>

            <tr className="subtotal-row">
              <td><strong>মোট ক্যাশ (Opening + Received)</strong></td>
              <td className={`amount ${(vOb + totalRcv) < 0 ? "negative" : ""}`}><strong>{(vOb + totalRcv).toFixed(2)}</strong></td>
            </tr>

            <tr className="spacer"><td colSpan={2}></td></tr>

            {/* Payment */}
            <tr className="section-payment"><td colSpan={2}>▶ ব্যয় (Payment)</td></tr>
            {payments.map((item, i) => (
              <tr key={i} className="item-row">
                <td>{item.particulars}</td>
                <td className="amount">{Number(item.amount).toFixed(2)}</td>
              </tr>
            ))}
            <tr className="total-row">
              <td>মোট ব্যয় (Total Payment)</td>
              <td className="amount" style={{ color: "#be123c" }}>{totalPay.toFixed(2)}</td>
            </tr>
            <tr className="subtotal-row">
              <td><strong>ক্লোজিং ব্যালেন্স (Closing Balance)</strong></td>
              <td className={`amount ${closBal < 0 ? "negative" : ""}`}><strong>{closBal.toFixed(2)}</strong></td>
            </tr>

            <tr className="spacer"><td colSpan={2}></td></tr>

            {/* Advance */}
            <tr className="section-advance"><td colSpan={2}>▶ অ্যাডভান্স/IOU</td></tr>
            {advances.map((item, i) => (
              <tr key={i} className="item-row">
                <td>{item.particulars}</td>
                <td className="amount">{Number(item.amount).toFixed(2)}</td>
              </tr>
            ))}
            <tr className="total-row">
              <td>মোট অ্যাডভান্স (Total Advance/IOU)</td>
              <td className="amount" style={{ color: "#b45309" }}>{totalAdv.toFixed(2)}</td>
            </tr>
          </tbody>
        </table>

        {/* Closing Cash in Hand highlight box */}
        <div className={`closing-box`}>
          <div className="closing-box-label">💵 ক্লোজিং ক্যাশ ইন হ্যান্ড (Closing Cash in Hand)</div>
          <div className={`closing-box-value ${closCash < 0 ? "negative" : ""}`}>৳ {closCash.toFixed(2)}</div>
        </div>

        {/* Signature */}
        <div className="signature-block">
          <div className="signature-item"><div className="signature-line">Checked by</div></div>
          <div className="signature-item"><div className="signature-line">Prepared by</div></div>
          <div className="signature-item"><div className="signature-line">Approved by</div></div>
        </div>

        {/* Footer */}
        <div className="pdf-footer">
          This document is generated by Quick-shopbd.com Fund Flow System · {printedAt}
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
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              size="sm"
              variant={showDashboard ? "default" : "outline"}
              className={cn("gap-2 text-xs", showDashboard ? "bg-gradient-to-r from-primary to-accent text-primary-foreground" : "glass border-white/30")}
              onClick={() => setShowDashboard((v) => !v)}
            >
              <LayoutDashboard className="h-3.5 w-3.5" />
              ড্যাশবোর্ড
            </Button>
            <Button
              size="sm"
              variant={showYearly ? "default" : "outline"}
              className={cn("gap-2 text-xs", showYearly ? "bg-gradient-to-r from-primary to-accent text-primary-foreground" : "glass border-white/30")}
              onClick={() => setShowYearly((v) => !v)}
            >
              <CalendarRange className="h-3.5 w-3.5" />
              বার্ষিক
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="gap-2 text-xs glass border-white/30"
              onClick={exportCSV}
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="gap-2 text-xs glass border-destructive/30 text-destructive hover:bg-destructive/10"
              onClick={exportMonthlyPDF}
            >
              <Printer className="h-3.5 w-3.5" />
              মাসিক PDF
            </Button>
            <ThemeToggle />
            <Button
              size="sm"
              variant="outline"
              className="gap-2 text-xs glass border-white/30"
              onClick={() => navigate("/salary-sheet")}
            >
              <DollarSign className="h-3.5 w-3.5" />
              স্যালারি শিট
            </Button>
            <Button onClick={() => { resetForm(); autoFillOpeningBalance(); setCreateOpen(true); }} className="gap-2 bg-gradient-to-r from-primary to-accent text-primary-foreground shadow-lg">
              <Plus className="h-4 w-4" /> নতুন এন্ট্রি
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-6 relative z-10 space-y-6">
        {/* Month filter */}
        <div className="flex items-center gap-2">
          <Button
            size="icon"
            variant="outline"
            className="h-9 w-9 glass border-white/30"
            onClick={() => setFilterDate((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1))}
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className="gap-2 glass border-white/30 min-w-[150px] justify-center">
                <CalendarIcon className="h-4 w-4" />
                {format(filterDate, "MMMM yyyy")}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0 glass-strong" align="start">
              <Calendar mode="single" selected={filterDate} onSelect={(d) => d && setFilterDate(d)} initialFocus className="p-3 pointer-events-auto" />
            </PopoverContent>
          </Popover>
          <Button
            size="icon"
            variant="outline"
            className="h-9 w-9 glass border-white/30"
            onClick={() => setFilterDate((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1))}
            disabled={filterDate >= new Date(new Date().getFullYear(), new Date().getMonth(), 1)}
          >
            <ArrowLeft className="h-4 w-4 rotate-180" />
          </Button>
        </div>

        {/* ===== DASHBOARD SECTION ===== */}
        {showDashboard && entries.length > 0 && (
          <div className="space-y-4 animate-fade-in">
            {/* Top summary cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                {
                  label: "ক্যাশ ইন হ্যান্ড", value: latestCash,
                  icon: <Wallet className="h-5 w-5" />, color: "text-primary",
                  bg: "from-primary/20 to-accent/20", border: "border-primary/20",
                  sub: "সর্বশেষ ক্লোজিং",
                },
                {
                  label: "ক্লোজিং ব্যালেন্স", value: latestBalance,
                  icon: <DollarSign className="h-5 w-5" />, color: latestBalance >= 0 ? "text-success" : "text-destructive",
                  bg: "from-success/20 to-success/10", border: "border-success/20",
                  sub: "সর্বশেষ",
                },
                {
                  label: "মাসিক আয়", value: monthTotalReceived,
                  icon: <TrendingUp className="h-5 w-5" />, color: "text-success",
                  bg: "from-success/20 to-emerald-500/10", border: "border-success/20",
                  sub: `${entries.length} দিনের মোট`,
                },
                {
                  label: "মাসিক ব্যয়", value: monthTotalPayment,
                  icon: <TrendingDown className="h-5 w-5" />, color: "text-destructive",
                  bg: "from-destructive/20 to-rose-500/10", border: "border-destructive/20",
                  sub: `${entries.length} দিনের মোট`,
                },
              ].map((stat, i) => (
                <Card key={i} className={cn("glass border", stat.border)}>
                  <CardContent className="p-4">
                    <div className={cn("inline-flex p-2 rounded-xl bg-gradient-to-br mb-2", stat.bg)}>
                      <span className={stat.color}>{stat.icon}</span>
                    </div>
                    <p className="text-xs text-muted-foreground">{stat.label}</p>
                    <p className={cn("text-xl font-bold mt-0.5", stat.color)}>৳{fmtNum(Math.round(Number(stat.value)))}</p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">{stat.sub}</p>
                  </CardContent>
                </Card>
              ))}
            </div>

            {/* Financial Ratio Cards */}
            {monthTotalReceived > 0 && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {/* Expense Ratio */}
                {(() => {
                  const expenseRatio = monthTotalReceived > 0 ? Math.round((monthTotalPayment / monthTotalReceived) * 100) : 0;
                  const profitMargin = monthTotalReceived > 0 ? Math.round(((monthTotalReceived - monthTotalPayment) / monthTotalReceived) * 100) : 0;
                  const avgDailyIncome = entries.length > 0 ? Math.round(monthTotalReceived / entries.length) : 0;
                  const avgDailyExpense = entries.length > 0 ? Math.round(monthTotalPayment / entries.length) : 0;
                  return (
                    <>
                      <Card className={cn("glass border", expenseRatio > 80 ? "border-destructive/30" : expenseRatio > 60 ? "border-warning/30" : "border-success/30")}>
                        <CardContent className="p-4">
                          <div className={cn("inline-flex p-2 rounded-xl bg-gradient-to-br mb-2", expenseRatio > 80 ? "from-destructive/20 to-destructive/10" : expenseRatio > 60 ? "from-warning/20 to-warning/10" : "from-success/20 to-success/10")}>
                            <Activity className={cn("h-5 w-5", expenseRatio > 80 ? "text-destructive" : expenseRatio > 60 ? "text-warning" : "text-success")} />
                          </div>
                          <p className="text-xs text-muted-foreground">ব্যয় অনুপাত</p>
                          <p className={cn("text-xl font-bold mt-0.5", expenseRatio > 80 ? "text-destructive" : expenseRatio > 60 ? "text-warning" : "text-success")}>{expenseRatio}%</p>
                          <p className="text-[10px] text-muted-foreground mt-0.5">আয়ের বিপরীতে ব্যয়</p>
                        </CardContent>
                      </Card>

                      <Card className={cn("glass border", profitMargin >= 20 ? "border-success/30" : profitMargin >= 0 ? "border-warning/30" : "border-destructive/30")}>
                        <CardContent className="p-4">
                          <div className={cn("inline-flex p-2 rounded-xl bg-gradient-to-br mb-2", profitMargin >= 20 ? "from-success/20 to-success/10" : profitMargin >= 0 ? "from-warning/20 to-warning/10" : "from-destructive/20 to-destructive/10")}>
                            <Target className={cn("h-5 w-5", profitMargin >= 20 ? "text-success" : profitMargin >= 0 ? "text-warning" : "text-destructive")} />
                          </div>
                          <p className="text-xs text-muted-foreground">প্রফিট মার্জিন</p>
                          <p className={cn("text-xl font-bold mt-0.5", profitMargin >= 20 ? "text-success" : profitMargin >= 0 ? "text-warning" : "text-destructive")}>{profitMargin}%</p>
                          <p className="text-[10px] text-muted-foreground mt-0.5">নেট মার্জিন শতাংশ</p>
                        </CardContent>
                      </Card>

                      <Card className="glass border-primary/20">
                        <CardContent className="p-4">
                          <div className="inline-flex p-2 rounded-xl bg-gradient-to-br from-primary/20 to-accent/20 mb-2">
                            <TrendingUp className="h-5 w-5 text-primary" />
                          </div>
                          <p className="text-xs text-muted-foreground">গড় দৈনিক আয়</p>
                          <p className="text-xl font-bold mt-0.5 text-primary">৳{fmtNum(avgDailyIncome)}</p>
                          <p className="text-[10px] text-muted-foreground mt-0.5">প্রতি দিন গড়ে</p>
                        </CardContent>
                      </Card>

                      <Card className="glass border-destructive/20">
                        <CardContent className="p-4">
                          <div className="inline-flex p-2 rounded-xl bg-gradient-to-br from-destructive/20 to-destructive/10 mb-2">
                            <TrendingDown className="h-5 w-5 text-destructive" />
                          </div>
                          <p className="text-xs text-muted-foreground">গড় দৈনিক ব্যয়</p>
                          <p className="text-xl font-bold mt-0.5 text-destructive">৳{fmtNum(avgDailyExpense)}</p>
                          <p className="text-[10px] text-muted-foreground mt-0.5">প্রতি দিন গড়ে</p>
                        </CardContent>
                      </Card>
                    </>
                  );
                })()}
              </div>
            )}

            {/* Net position + advance summary */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Net Position */}
              <Card className="glass border-white/30">
                <CardHeader className="pb-2 pt-4 px-4">
                  <CardTitle className="text-sm font-semibold text-foreground flex items-center gap-2">
                    <BarChart2 className="h-4 w-4 text-primary" /> মাসিক নেট পজিশন
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-4 space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">মোট আয়</span>
                    <span className="font-bold text-success">+ ৳{fmtNum(Math.round(monthTotalReceived))}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">মোট ব্যয়</span>
                    <span className="font-bold text-destructive">- ৳{fmtNum(Math.round(monthTotalPayment))}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">মোট অ্যাডভান্স</span>
                    <span className="font-bold text-warning">- ৳{fmtNum(Math.round(monthTotalAdvance))}</span>
                  </div>
                  <Separator />
                  <div className={cn(
                    "flex justify-between items-center p-3 rounded-xl border font-bold text-lg",
                    netPosition >= 0 ? "bg-success/10 border-success/20 text-success" : "bg-destructive/10 border-destructive/20 text-destructive"
                  )}>
                    <span className="text-sm">নেট পজিশন</span>
                    <span>{netPosition >= 0 ? "+" : ""}৳{fmtNum(Math.round(netPosition))}</span>
                  </div>
                </CardContent>
              </Card>

              {/* Advance Summary */}
              <Card className="glass border-white/30">
                <CardHeader className="pb-2 pt-4 px-4">
                  <CardTitle className="text-sm font-semibold text-foreground flex items-center gap-2">
                    <Users className="h-4 w-4 text-warning" /> অ্যাডভান্স — কার কাছে কত পাবো
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-4">
                  {advanceSummaryList.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-4">এই মাসে কোনো অ্যাডভান্স নেই</p>
                  ) : (
                    <div className="space-y-2 max-h-44 overflow-y-auto">
                      {advanceSummaryList.map(({ name, total }) => (
                        <div key={name} className="flex justify-between items-center p-2 rounded-lg bg-warning/5 border border-warning/10">
                          <span className="text-sm text-foreground font-medium">{name}</span>
                          <span className="text-sm font-bold text-warning">৳{fmtNum(Math.round(total))}</span>
                        </div>
                      ))}
                      <div className="flex justify-between items-center p-2 rounded-lg bg-warning/15 border border-warning/20 font-bold">
                        <span className="text-sm text-foreground">মোট অ্যাডভান্স</span>
                        <span className="text-sm text-warning">৳{fmtNum(Math.round(monthTotalAdvance))}</span>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Monthly comparison card */}
            {hasPrevData && (
              <Card className="glass border-white/30">
                <CardHeader className="pb-2 pt-4 px-4">
                  <CardTitle className="text-sm font-semibold text-foreground flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-primary" />
                    মাসিক তুলনা — আগের মাসের তুলনায় পরিবর্তন
                    <span className="ml-auto text-[10px] font-normal text-muted-foreground bg-muted/50 px-2 py-0.5 rounded-full">
                      {format(prevMonth, "MMMM")} → {format(filterDate, "MMMM")}
                    </span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-4">
                  <div className="grid grid-cols-3 gap-3">
                    {[
                      {
                        label: "আয়",
                        curr: monthTotalReceived,
                        prev: prevMonthReceived,
                        change: receivedChange,
                        color: "success",
                        icon: <TrendingUp className="h-4 w-4" />,
                      },
                      {
                        label: "ব্যয়",
                        curr: monthTotalPayment,
                        prev: prevMonthPayment,
                        change: paymentChange,
                        // For expense, increase is bad (red), decrease is good (green)
                        color: paymentChange > 0 ? "destructive" : "success",
                        icon: <TrendingDown className="h-4 w-4" />,
                      },
                      {
                        label: "অ্যাডভান্স",
                        curr: monthTotalAdvance,
                        prev: prevMonthAdvance,
                        change: advanceChange,
                        color: advanceChange > 0 ? "warning" : "success",
                        icon: <Wallet className="h-4 w-4" />,
                      },
                    ].map(({ label, curr, prev, change, color, icon }) => (
                      <div
                        key={label}
                        className={cn(
                          "rounded-xl p-3 border flex flex-col gap-1",
                          color === "success" && "bg-success/5 border-success/20",
                          color === "destructive" && "bg-destructive/5 border-destructive/20",
                          color === "warning" && "bg-warning/5 border-warning/20",
                        )}
                      >
                        <div className={cn(
                          "flex items-center gap-1 text-xs font-medium",
                          color === "success" && "text-success",
                          color === "destructive" && "text-destructive",
                          color === "warning" && "text-warning",
                        )}>
                          {icon} {label}
                        </div>
                        <p className="text-base font-bold text-foreground">৳{fmtNum(Math.round(curr))}</p>
                        <div className="flex items-center gap-1 mt-0.5">
                          <span className={cn(
                            "inline-flex items-center gap-0.5 text-[11px] font-bold px-1.5 py-0.5 rounded-full",
                            change > 0
                              ? color === "success" ? "bg-success/15 text-success" : color === "destructive" ? "bg-destructive/15 text-destructive" : "bg-warning/15 text-warning"
                              : change < 0 ? "bg-success/15 text-success" : "bg-muted text-muted-foreground"
                          )}>
                            {change > 0 ? "▲" : change < 0 ? "▼" : "—"} {Math.abs(change)}%
                          </span>
                        </div>
                        <p className="text-[10px] text-muted-foreground">আগের মাস: ৳{fmtNum(Math.round(prev))}</p>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Daily line chart */}
            {lineChartData.length > 0 && (
              <Card className="glass border-white/30">
                <CardHeader className="pb-2 pt-4 px-4">
                  <CardTitle className="text-sm font-semibold text-foreground flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-primary" />
                    {format(filterDate, "MMMM yyyy")} — দৈনিক আয় বনাম ব্যয়
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-2 pb-4">
                  <ResponsiveContainer width="100%" height={220}>
                    <LineChart data={lineChartData} margin={{ top: 8, right: 16, left: 0, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.4} />
                      <XAxis dataKey="day" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} interval={lineChartData.length > 10 ? 2 : 0} />
                      <YAxis tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} tickFormatter={(v) => v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v)} width={40} />
                      <Tooltip contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: 12, color: "hsl(var(--popover-foreground))" }} formatter={(value: number) => [`৳${value.toLocaleString("bn-BD")}`, undefined]} />
                      <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                      <Line type="monotone" dataKey="আয়" stroke="hsl(142, 71%, 45%)" strokeWidth={2.5} dot={{ r: 4, fill: "hsl(142, 71%, 45%)" }} activeDot={{ r: 6 }} />
                      <Line type="monotone" dataKey="ব্যয়" stroke="hsl(var(--destructive))" strokeWidth={2.5} dot={{ r: 4, fill: "hsl(var(--destructive))" }} activeDot={{ r: 6 }} />
                      <Line type="monotone" dataKey="ক্যাশ ইন হ্যান্ড" stroke="hsl(var(--primary))" strokeWidth={2} strokeDasharray="5 3" dot={{ r: 3 }} activeDot={{ r: 5 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            )}

            {/* Sector bar charts */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Income sources */}
              {receivedChartData.length > 0 && (
                <Card className="glass border-white/30">
                  <CardHeader className="pb-2 pt-4 px-4">
                    <CardTitle className="text-sm font-semibold flex items-center gap-2 text-success">
                      <TrendingUp className="h-4 w-4" /> আয়ের উৎস — খাত ভিত্তিক
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="px-2 pb-4">
                    <ResponsiveContainer width="100%" height={200}>
                      <BarChart data={receivedChartData} margin={{ top: 4, right: 8, left: 0, bottom: 30 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.3} />
                        <XAxis dataKey="name" tick={{ fontSize: 9, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} angle={-30} textAnchor="end" interval={0} />
                        <YAxis tick={{ fontSize: 9, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} tickFormatter={(v) => v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v)} width={36} />
                        <Tooltip
                          contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: 11 }}
                          formatter={(value: number, _name, props) => [`৳${value.toLocaleString("bn-BD")}`, props.payload.fullName]}
                        />
                        <Bar dataKey="amount" radius={[4, 4, 0, 0]}>
                          {receivedChartData.map((_, index) => (
                            <Cell key={index} fill={`hsl(142, ${60 + index * 5}%, ${45 + index * 2}%)`} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>
              )}

              {/* Expense sectors */}
              {paymentChartData.length > 0 && (
                <Card className="glass border-white/30">
                  <CardHeader className="pb-2 pt-4 px-4">
                    <CardTitle className="text-sm font-semibold flex items-center gap-2 text-destructive">
                      <TrendingDown className="h-4 w-4" /> ব্যয়ের খাত — বিভাগ ভিত্তিক
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="px-2 pb-4">
                    <ResponsiveContainer width="100%" height={200}>
                      <BarChart data={paymentChartData} margin={{ top: 4, right: 8, left: 0, bottom: 30 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.3} />
                        <XAxis dataKey="name" tick={{ fontSize: 9, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} angle={-30} textAnchor="end" interval={0} />
                        <YAxis tick={{ fontSize: 9, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} tickFormatter={(v) => v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v)} width={36} />
                        <Tooltip
                          contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: 11 }}
                          formatter={(value: number, _name, props) => [`৳${value.toLocaleString("bn-BD")}`, props.payload.fullName]}
                        />
                        <Bar dataKey="amount" radius={[4, 4, 0, 0]}>
                          {paymentChartData.map((_, index) => (
                            <Cell key={index} fill={`hsl(0, ${70 - index * 4}%, ${55 - index * 2}%)`} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
        )}

        {/* ===== YEARLY SUMMARY SECTION ===== */}
        {showYearly && (
          <div className="space-y-4 animate-fade-in">
            <Card className="glass border-white/30">
              <CardHeader className="pb-3 pt-4 px-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <CardTitle className="text-sm font-semibold text-foreground flex items-center gap-2">
                    <CalendarRange className="h-4 w-4 text-primary" />
                    বার্ষিক সামারি — {yearlyYear}
                  </CardTitle>
                  {/* Year selector */}
                  <div className="flex items-center gap-2">
                    <Button size="icon" variant="outline" className="h-7 w-7 glass border-white/30" onClick={() => setYearlyYear((y) => y - 1)}>
                      <ArrowLeft className="h-3.5 w-3.5" />
                    </Button>
                    <span className="text-sm font-bold text-foreground min-w-[48px] text-center">{yearlyYear}</span>
                    <Button size="icon" variant="outline" className="h-7 w-7 glass border-white/30" onClick={() => setYearlyYear((y) => Math.min(y + 1, new Date().getFullYear()))}>
                      <ArrowLeft className="h-3.5 w-3.5 rotate-180" />
                    </Button>
                  </div>
                </div>

                {/* Yearly totals */}
                {yearlyEntries.length > 0 && (
                  <div className="grid grid-cols-3 gap-2 mt-3">
                    <div className="text-center p-2 rounded-lg bg-success/10 border border-success/20">
                      <p className="text-[10px] text-muted-foreground">বার্ষিক আয়</p>
                      <p className="text-sm font-bold text-success">৳{fmtNum(Math.round(yearlyTotal.received))}</p>
                    </div>
                    <div className="text-center p-2 rounded-lg bg-destructive/10 border border-destructive/20">
                      <p className="text-[10px] text-muted-foreground">বার্ষিক ব্যয়</p>
                      <p className="text-sm font-bold text-destructive">৳{fmtNum(Math.round(yearlyTotal.payment))}</p>
                    </div>
                    <div className={cn("text-center p-2 rounded-lg border", (yearlyTotal.received - yearlyTotal.payment) >= 0 ? "bg-primary/10 border-primary/20" : "bg-destructive/10 border-destructive/20")}>
                      <p className="text-[10px] text-muted-foreground">নেট পজিশন</p>
                      <p className={cn("text-sm font-bold", (yearlyTotal.received - yearlyTotal.payment) >= 0 ? "text-primary" : "text-destructive")}>
                        {(yearlyTotal.received - yearlyTotal.payment) >= 0 ? "+" : ""}৳{fmtNum(Math.round(yearlyTotal.received - yearlyTotal.payment))}
                      </p>
                    </div>
                  </div>
                )}
              </CardHeader>
              <CardContent className="px-2 pb-4">
                {yearlyEntries.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <CalendarRange className="h-10 w-10 mx-auto mb-2 opacity-30" />
                    <p className="text-sm">{yearlyYear} সালে কোনো ডাটা নেই</p>
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height={280}>
                    <BarChart data={yearlyChartData} margin={{ top: 8, right: 12, left: 0, bottom: 5 }} barGap={2}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.3} />
                      <XAxis
                        dataKey="month"
                        tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                        tickLine={false}
                        axisLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(v) => v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v)}
                        width={42}
                      />
                      <Tooltip
                        contentStyle={{
                          background: "hsl(var(--popover))",
                          border: "1px solid hsl(var(--border))",
                          borderRadius: "8px",
                          fontSize: 12,
                          color: "hsl(var(--popover-foreground))",
                        }}
                        formatter={(value: number, name: string) => [`৳${value.toLocaleString("bn-BD")}`, name]}
                        cursor={{ fill: "hsl(var(--muted))", opacity: 0.3 }}
                      />
                      <Legend wrapperStyle={{ fontSize: 11, paddingTop: 10 }} />
                      <Bar dataKey="আয়" fill="hsl(142, 71%, 45%)" radius={[3, 3, 0, 0]} maxBarSize={32} />
                      <Bar dataKey="ব্যয়" fill="hsl(var(--destructive))" radius={[3, 3, 0, 0]} maxBarSize={32} />
                      <Bar dataKey="ক্যাশ ইন হ্যান্ড" fill="hsl(var(--primary))" radius={[3, 3, 0, 0]} maxBarSize={32} opacity={0.75} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </div>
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
          <div className="space-y-3">
            {/* Running Balance Header */}
            <div className="flex items-center justify-between text-xs text-muted-foreground px-1">
              <span className="flex items-center gap-1"><ChevronRight className="h-3 w-3" /> {format(filterDate, "MMMM yyyy")} — মোট {entries.length}টি এন্ট্রি</span>
              <span className="flex items-center gap-1 text-primary font-medium">
                <Activity className="h-3 w-3" /> মাসিক নেট: {netPosition >= 0 ? "+" : ""}৳{fmtNum(Math.round(netPosition))}
              </span>
            </div>
            {(() => {
              // Calculate running balance sorted ascending
              const sortedAsc = [...entries].sort((a, b) => a.entry_date.localeCompare(b.entry_date));
              let runningTotal = 0;
              const runningMap: Record<string, number> = {};
              sortedAsc.forEach((e) => {
                runningTotal += Number(e.total_received) - Number(e.total_payment);
                runningMap[e.id] = runningTotal;
              });
              return entries.map((entry) => {
                const runningNet = runningMap[entry.id] ?? 0;
                const dayNet = Number(entry.total_received) - Number(entry.total_payment);
                return (
                  <Card key={entry.id} className="glass border-white/30 card-hover cursor-pointer" onClick={() => { setViewEntry(entry); setViewOpen(true); }}>
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <CalendarIcon className="h-4 w-4 text-primary" />
                          <span className="font-bold text-foreground">{format(new Date(entry.entry_date + "T00:00:00"), "dd MMM yyyy")}</span>
                          {/* Day net badge */}
                          <span className={cn(
                            "text-[10px] font-bold px-2 py-0.5 rounded-full",
                            dayNet >= 0 ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive"
                          )}>
                            {dayNet >= 0 ? "+" : ""}৳{fmtNum(Math.round(dayNet))}
                          </span>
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
                      <div className="grid grid-cols-4 gap-2 text-xs">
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
                        {/* Running balance */}
                        <div className={cn("text-center p-2 rounded-lg", runningNet >= 0 ? "bg-accent/10" : "bg-warning/10")}>
                          <p className="text-muted-foreground">চলমান নেট</p>
                          <p className={cn("font-bold text-[11px]", runningNet >= 0 ? "text-accent-foreground" : "text-warning")}>
                            {runningNet >= 0 ? "+" : ""}৳{fmtNum(Math.round(runningNet))}
                          </p>
                        </div>
                      </div>
                      {/* Creator / Editor info */}
                      <div className="flex items-center justify-between mt-2 text-[10px] text-muted-foreground">
                        {entry.created_by && profilesMap[entry.created_by] && (
                          <span>✏️ তৈরি: <span className="font-semibold text-foreground">{profilesMap[entry.created_by]}</span></span>
                        )}
                        {entry.updated_by && profilesMap[entry.updated_by] && (
                          <span>🔄 সম্পাদনা: <span className="font-semibold text-foreground">{profilesMap[entry.updated_by]}</span></span>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              });
            })()}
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
                <div className="relative">
                  <Input
                    type="number"
                    value={openingBalance}
                    readOnly
                    className="bg-muted/40 border-white/20 text-foreground font-semibold cursor-not-allowed pr-10"
                  />
                  <div className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-muted-foreground font-medium bg-muted/60 px-1.5 py-0.5 rounded">অটো</div>
                </div>
                <p className="text-[10px] text-muted-foreground">আগের এন্ট্রির ক্লোজিং ব্যালেন্স থেকে স্বয়ংক্রিয়ভাবে নেওয়া হয়েছে</p>
              </div>
            </div>

            <Separator />
            {ItemSection({ title: "আয় (Received)", items: receivedItems, type: "received", icon: <TrendingUp className="h-4 w-4 text-success" /> })}
            <Separator />
            {ItemSection({ title: "ব্যয় (Payment)", items: paymentItems, type: "payment", icon: <TrendingDown className="h-4 w-4 text-destructive" /> })}
            <Separator />
            {ItemSection({ title: "অ্যাডভান্স/IOU", items: advanceItems, type: "advance", icon: <DollarSign className="h-4 w-4 text-warning" /> })}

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
              <DialogTitle className="text-foreground">ফান্ড ফ্লো — {viewEntry && format(new Date(viewEntry.entry_date + "T00:00:00"), "dd MMM yyyy")}</DialogTitle>
              <Button size="sm" variant="outline" className="gap-2 border-primary/30 text-primary hover:bg-primary/10" onClick={handlePrint}>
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
              {/* Creator / Editor info */}
              <div className="flex items-center justify-between text-xs text-muted-foreground pt-2 border-t border-border/50">
                {viewEntry.created_by && profilesMap[viewEntry.created_by] && (
                  <span>✏️ তৈরি করেছেন: <span className="font-semibold text-foreground">{profilesMap[viewEntry.created_by]}</span></span>
                )}
                {viewEntry.updated_by && profilesMap[viewEntry.updated_by] && (
                  <span>🔄 সম্পাদনা: <span className="font-semibold text-foreground">{profilesMap[viewEntry.updated_by]}</span>{viewEntry.updated_at && ` (${format(new Date(viewEntry.updated_at), "dd MMM, HH:mm")})`}</span>
                )}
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
                <div className="relative">
                  <Input type="number" value={editOpeningBalance} readOnly className="bg-muted/40 border-white/20 text-foreground font-semibold cursor-not-allowed pr-10" />
                  <div className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-muted-foreground font-medium bg-muted/60 px-1.5 py-0.5 rounded">অটো</div>
                </div>
                <p className="text-[10px] text-muted-foreground">পরিবর্তন করা যাবে না</p>
              </div>
            </div>

            <Separator />
            {ItemSection({ title: "আয় (Received)", items: editReceivedItems, type: "received", icon: <TrendingUp className="h-4 w-4 text-success" />, isEdit: true })}
            <Separator />
            {ItemSection({ title: "ব্যয় (Payment)", items: editPaymentItems, type: "payment", icon: <TrendingDown className="h-4 w-4 text-destructive" />, isEdit: true })}
            <Separator />
            {ItemSection({ title: "অ্যাডভান্স/IOU", items: editAdvanceItems, type: "advance", icon: <DollarSign className="h-4 w-4 text-warning" />, isEdit: true })}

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
