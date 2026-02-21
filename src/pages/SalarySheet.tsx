import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { ArrowLeft, Plus, Trash2, Pencil, Printer, Users, DollarSign, CalendarIcon, Save, UserPlus, Wallet, History, AlertCircle, FileText, CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { Link, useNavigate } from "react-router-dom";
import logo from "@/assets/logo.png";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";
import { AttendanceCalendar } from "@/components/AttendanceCalendar";

interface Employee {
  id: string;
  name: string;
  designation: string | null;
  basic_salary: number;
  is_active: boolean;
}

interface SalarySheet {
  id: string;
  sheet_month: string;
  status: string;
  created_at: string;
  finalized_at: string | null;
}

interface SalarySheetItem {
  id: string;
  sheet_id: string;
  employee_id: string;
  basic_salary: number;
  duty_days: number;
  bonus: number;
  overtime: number;
  commission: number;
  deduction: number;
  advance: number;
  other_allowance: number;
  other_allowance_note: string | null;
  net_payable: number;
  paid_amount: number;
  is_paid: boolean;
  paid_at: string | null;
}

const SalarySheetPage = () => {
  const { user, loading: authLoading } = useAuth();
  const { isAdmin, isLoading: roleLoading } = useUserRole(user?.id);
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState("sheet");
  const [filterDate, setFilterDate] = useState<Date>(new Date());
  
  // Employee dialog
  const [empDialogOpen, setEmpDialogOpen] = useState(false);
  const [editingEmp, setEditingEmp] = useState<Employee | null>(null);
  const [empName, setEmpName] = useState("");
  const [empDesignation, setEmpDesignation] = useState("");
  const [empBasicSalary, setEmpBasicSalary] = useState("");

  // Attendance dialog
  const [attendanceEmp, setAttendanceEmp] = useState<Employee | null>(null);

  // Sheet items state
  const [sheetItems, setSheetItems] = useState<Record<string, {
    basic_salary: number;
    duty_days: number;
    bonus: number;
    overtime: number;
    commission: number;
    deduction: number;
    advance: number;
    other_allowance: number;
    other_allowance_note: string;
  }>>({});

  useEffect(() => {
    if (authLoading || roleLoading) return;
    if (!user) { navigate("/auth"); return; }
    if (!isAdmin) { navigate("/notes"); return; }
  }, [authLoading, roleLoading, user, isAdmin, navigate]);

  // Fetch employees
  const { data: employees = [] } = useQuery({
    queryKey: ["employees"],
    queryFn: async () => {
      const { data, error } = await supabase.from("employees").select("*").order("name");
      if (error) throw error;
      return data as Employee[];
    },
    enabled: !!user && isAdmin,
  });

  const activeEmployees = employees.filter(e => e.is_active);

  // Fetch current month sheet
  const sheetMonth = format(new Date(filterDate.getFullYear(), filterDate.getMonth(), 1), "yyyy-MM-dd");
  const { data: currentSheet } = useQuery({
    queryKey: ["salary-sheet", sheetMonth],
    queryFn: async () => {
      const { data, error } = await supabase.from("salary_sheets").select("*").eq("sheet_month", sheetMonth).maybeSingle();
      if (error) throw error;
      return data as SalarySheet | null;
    },
    enabled: !!user && isAdmin,
  });

  // Fetch sheet items
  const { data: existingItems = [] } = useQuery({
    queryKey: ["salary-sheet-items", currentSheet?.id],
    queryFn: async () => {
      if (!currentSheet) return [];
      const { data, error } = await supabase.from("salary_sheet_items").select("*").eq("sheet_id", currentSheet.id);
      if (error) throw error;
      return data as SalarySheetItem[];
    },
    enabled: !!currentSheet,
  });

  // Fetch ALL salary sheets for history tab
  const { data: allSheets = [] } = useQuery({
    queryKey: ["all-salary-sheets"],
    queryFn: async () => {
      const { data, error } = await supabase.from("salary_sheets").select("*").order("sheet_month", { ascending: false });
      if (error) throw error;
      return data as SalarySheet[];
    },
    enabled: !!user && isAdmin && activeTab === "history",
  });

  // Fetch ALL salary sheet items for history
  const { data: allSheetItems = [] } = useQuery({
    queryKey: ["all-salary-sheet-items", allSheets.map(s => s.id).join(",")],
    queryFn: async () => {
      if (allSheets.length === 0) return [];
      const sheetIds = allSheets.map(s => s.id);
      const { data, error } = await supabase.from("salary_sheet_items").select("*").in("sheet_id", sheetIds);
      if (error) throw error;
      return data as SalarySheetItem[];
    },
    enabled: allSheets.length > 0 && activeTab === "history",
  });

  // Fetch advance data from fund_flow for current month (cumulative up to current month)
  const { data: fundFlowAdvances = [] } = useQuery({
    queryKey: ["fund-flow-advances", format(filterDate, "yyyy-MM")],
    queryFn: async () => {
      const endOfMonth = format(new Date(filterDate.getFullYear(), filterDate.getMonth() + 1, 0), "yyyy-MM-dd");
      // Get ALL entries up to end of this month for cumulative advance
      const { data: entries, error: entryErr } = await supabase
        .from("fund_flow_entries")
        .select("id")
        .lte("entry_date", endOfMonth);
      if (entryErr) throw entryErr;
      if (!entries || entries.length === 0) return [];
      const entryIds = entries.map(e => e.id);
      const { data: items, error: itemErr } = await supabase
        .from("fund_flow_items")
        .select("*")
        .in("entry_id", entryIds)
        .eq("item_type", "advance");
      if (itemErr) throw itemErr;
      return items || [];
    },
    enabled: !!user && isAdmin,
  });

  // Fetch this month's advance separately for display
  const { data: thisMonthAdvances = [] } = useQuery({
    queryKey: ["fund-flow-advances-this-month", format(filterDate, "yyyy-MM")],
    queryFn: async () => {
      const startOfMonth = format(new Date(filterDate.getFullYear(), filterDate.getMonth(), 1), "yyyy-MM-dd");
      const endOfMonth = format(new Date(filterDate.getFullYear(), filterDate.getMonth() + 1, 0), "yyyy-MM-dd");
      const { data: entries, error: entryErr } = await supabase
        .from("fund_flow_entries")
        .select("id")
        .gte("entry_date", startOfMonth)
        .lte("entry_date", endOfMonth);
      if (entryErr) throw entryErr;
      if (!entries || entries.length === 0) return [];
      const entryIds = entries.map(e => e.id);
      const { data: items, error: itemErr } = await supabase
        .from("fund_flow_items")
        .select("*")
        .in("entry_id", entryIds)
        .eq("item_type", "advance");
      if (itemErr) throw itemErr;
      return items || [];
    },
    enabled: !!user && isAdmin,
  });

  // Calculate cumulative advance per employee name
  const getAdvanceForEmployee = (empName: string): number => {
    return fundFlowAdvances
      .filter(item => item.particulars.trim().toLowerCase() === empName.trim().toLowerCase())
      .reduce((sum, item) => sum + Number(item.amount), 0);
  };

  // This month's advance for display
  const getThisMonthAdvance = (empName: string): number => {
    return thisMonthAdvances
      .filter(item => item.particulars.trim().toLowerCase() === empName.trim().toLowerCase())
      .reduce((sum, item) => sum + Number(item.amount), 0);
  };

  // Calculate effective salary based on duty days
  const calcEffectiveSalary = (basicSalary: number, dutyDays: number): number => {
    return (basicSalary / 30) * dutyDays;
  };

  // Initialize sheet items when employees or existing items change
  useEffect(() => {
    const items: typeof sheetItems = {};
    activeEmployees.forEach(emp => {
      const existing = existingItems.find(i => i.employee_id === emp.id);
      const advanceFromFund = getAdvanceForEmployee(emp.name);
      if (existing) {
        items[emp.id] = {
          basic_salary: existing.basic_salary,
          duty_days: existing.duty_days ?? 30,
          bonus: existing.bonus,
          overtime: existing.overtime,
          commission: existing.commission,
          deduction: existing.deduction,
          advance: advanceFromFund,
          other_allowance: existing.other_allowance,
          other_allowance_note: existing.other_allowance_note || "",
        };
      } else {
        items[emp.id] = {
          basic_salary: emp.basic_salary,
          duty_days: 30,
          bonus: 0,
          overtime: 0,
          commission: 0,
          deduction: 0,
          advance: advanceFromFund,
          other_allowance: 0,
          other_allowance_note: "",
        };
      }
    });
    setSheetItems(items);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeEmployees.length, existingItems.length, fundFlowAdvances.length, sheetMonth]);

  const calcNetPayable = (item: typeof sheetItems[string]) => {
    const effectiveSalary = calcEffectiveSalary(item.basic_salary, item.duty_days);
    return effectiveSalary + item.bonus + item.overtime + item.commission + item.other_allowance - item.deduction - item.advance;
  };

  // Employee CRUD
  const addEmployeeMutation = useMutation({
    mutationFn: async () => {
      if (editingEmp) {
        const { error } = await supabase.from("employees").update({
          name: empName, designation: empDesignation || null, basic_salary: Number(empBasicSalary) || 0, updated_at: new Date().toISOString(),
        }).eq("id", editingEmp.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("employees").insert({
          name: empName, designation: empDesignation || null, basic_salary: Number(empBasicSalary) || 0, created_by: user?.id,
        });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast({ title: editingEmp ? "✅ আপডেট হয়েছে" : "✅ এমপ্লয়ী যোগ হয়েছে" });
      queryClient.invalidateQueries({ queryKey: ["employees"] });
      setEmpDialogOpen(false);
      resetEmpForm();
    },
    onError: () => toast({ title: "সমস্যা হয়েছে", variant: "destructive" }),
  });

  const toggleEmployeeActive = useMutation({
    mutationFn: async (emp: Employee) => {
      const { error } = await supabase.from("employees").update({ is_active: !emp.is_active, updated_at: new Date().toISOString() }).eq("id", emp.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["employees"] });
      toast({ title: "✅ আপডেট হয়েছে" });
    },
  });

  const resetEmpForm = () => {
    setEmpName(""); setEmpDesignation(""); setEmpBasicSalary(""); setEditingEmp(null);
  };

  const openEditEmp = (emp: Employee) => {
    setEditingEmp(emp);
    setEmpName(emp.name);
    setEmpDesignation(emp.designation || "");
    setEmpBasicSalary(String(emp.basic_salary));
    setEmpDialogOpen(true);
  };

  // Save salary sheet
  const saveSalarySheet = useMutation({
    mutationFn: async () => {
      let sheetId = currentSheet?.id;
      if (!sheetId) {
        const { data, error } = await supabase.from("salary_sheets").insert({
          sheet_month: sheetMonth, created_by: user?.id,
        }).select().single();
        if (error) throw error;
        sheetId = data.id;
      }
      // Delete existing items
      await supabase.from("salary_sheet_items").delete().eq("sheet_id", sheetId);
      // Insert new items
      const items = activeEmployees.map(emp => {
        const item = sheetItems[emp.id];
        if (!item) return null;
        const net = calcNetPayable(item);
        const existingItem = existingItems.find(i => i.employee_id === emp.id);
        return {
          sheet_id: sheetId!,
          employee_id: emp.id,
          basic_salary: item.basic_salary,
          duty_days: item.duty_days,
          bonus: item.bonus,
          overtime: item.overtime,
          commission: item.commission,
          deduction: item.deduction,
          advance: item.advance,
          other_allowance: item.other_allowance,
          other_allowance_note: item.other_allowance_note || null,
          net_payable: net,
          paid_amount: existingItem?.paid_amount || 0,
          is_paid: existingItem?.is_paid || false,
        };
      }).filter(Boolean);
      if (items.length > 0) {
        const { error } = await supabase.from("salary_sheet_items").insert(items);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast({ title: "✅ স্যালারি শিট সেভ হয়েছে" });
      queryClient.invalidateQueries({ queryKey: ["salary-sheet"] });
      queryClient.invalidateQueries({ queryKey: ["salary-sheet-items"] });
    },
    onError: () => toast({ title: "সেভ করতে সমস্যা হয়েছে", variant: "destructive" }),
  });

  // Finalize sheet
  const finalizeSheet = useMutation({
    mutationFn: async () => {
      if (!currentSheet) return;
      const { error } = await supabase.from("salary_sheets").update({
        status: "finalized", finalized_at: new Date().toISOString(),
      }).eq("id", currentSheet.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: "✅ স্যালারি শিট ফাইনালাইজ হয়েছে" });
      queryClient.invalidateQueries({ queryKey: ["salary-sheet"] });
    },
  });

  // Mark as paid
  const markPaid = useMutation({
    mutationFn: async ({ itemId, amount }: { itemId: string; amount: number }) => {
      const { error } = await supabase.from("salary_sheet_items").update({
        paid_amount: amount, is_paid: true, paid_at: new Date().toISOString(),
      }).eq("id", itemId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: "✅ পেমেন্ট রেকর্ড হয়েছে" });
      queryClient.invalidateQueries({ queryKey: ["salary-sheet-items"] });
    },
  });

  // Update sheet item field
  const updateSheetItem = (empId: string, field: string, value: number | string) => {
    setSheetItems(prev => ({
      ...prev,
      [empId]: { ...prev[empId], [field]: typeof value === "string" ? value : Number(value) || 0 },
    }));
  };

  // Generate slip HTML for one employee (with optional office copy label)
  const generateSlipHtml = (emp: Employee, item: typeof sheetItems[string], isOfficeCopy: boolean = false) => {
    const net = calcNetPayable(item);
    const effectiveSalary = calcEffectiveSalary(item.basic_salary, item.duty_days);
    const existingItem = existingItems.find(i => i.employee_id === emp.id);
    const paidAmount = existingItem?.paid_amount || 0;
    const due = net - paidAmount;
    const monthLabel = format(filterDate, "MMMM yyyy");
    const thisMonthAdv = getThisMonthAdvance(emp.name);

    return `
      <div class="slip">
        ${isOfficeCopy ? '<div class="copy-label">অফিস কপি / Office Copy</div>' : ''}
        <div class="header">
          <div class="company">Quick-shopbd.com</div>
          <div class="subtitle">বেতন স্লিপ / Salary Slip</div>
          <div class="month-badge">${monthLabel}</div>
        </div>
        <div class="emp-info">
          <div><div class="emp-label">নাম / Name</div><div class="emp-value">${emp.name}</div></div>
          <div><div class="emp-label">পদবী / Designation</div><div class="emp-value">${emp.designation || "—"}</div></div>
          <div><div class="emp-label">ডিউটি ডেইজ</div><div class="emp-value">${item.duty_days} দিন</div></div>
        </div>
        <table>
          <thead><tr><th>বিবরণ</th><th style="text-align:right">পরিমাণ (৳)</th></tr></thead>
          <tbody>
            <tr><td>বেসিক স্যালারি (${Number(item.basic_salary).toFixed(0)} ÷ 30 × ${item.duty_days})</td><td class="amount earning">${effectiveSalary.toFixed(2)}</td></tr>
            ${item.bonus > 0 ? `<tr><td>বোনাস / ইনসেনটিভ</td><td class="amount earning">${Number(item.bonus).toFixed(2)}</td></tr>` : ""}
            ${item.overtime > 0 ? `<tr><td>ওভারটাইম</td><td class="amount earning">${Number(item.overtime).toFixed(2)}</td></tr>` : ""}
            ${item.commission > 0 ? `<tr><td>কমিশন</td><td class="amount earning">${Number(item.commission).toFixed(2)}</td></tr>` : ""}
            ${item.other_allowance > 0 ? `<tr><td>অন্যান্য${item.other_allowance_note ? ` (${item.other_allowance_note})` : ""}</td><td class="amount earning">${Number(item.other_allowance).toFixed(2)}</td></tr>` : ""}
            <tr style="background:#f8fafc"><td><strong>মোট আয়</strong></td><td class="amount" style="color:#15803d"><strong>${(effectiveSalary + item.bonus + item.overtime + item.commission + item.other_allowance).toFixed(2)}</strong></td></tr>
            ${item.deduction > 0 ? `<tr><td>কর্তন / ডিডাকশন</td><td class="amount deduct">-${Number(item.deduction).toFixed(2)}</td></tr>` : ""}
            ${item.advance > 0 ? `<tr><td>অ্যাডভান্স কর্তন (সর্বমোট)${thisMonthAdv > 0 ? ` <small>(এই মাস: ৳${thisMonthAdv.toFixed(2)})</small>` : ""}</td><td class="amount deduct">-${Number(item.advance).toFixed(2)}</td></tr>` : ""}
            <tr style="background:#f8fafc"><td><strong>মোট কর্তন</strong></td><td class="amount deduct"><strong>-${(item.deduction + item.advance).toFixed(2)}</strong></td></tr>
          </tbody>
        </table>
        <div class="net-box">
          <div class="net-label">নেট প্রদেয় / Net Payable</div>
          <div class="net-value">৳${net.toFixed(2)}</div>
        </div>
        ${paidAmount > 0 ? `<div class="paid-box"><span>প্রদত্ত / Paid</span><span style="color:#15803d;font-weight:600">৳${paidAmount.toFixed(2)}</span></div>` : ""}
        ${due > 0 ? `<div class="due-box"><span>বকেয়া / Due</span><span>৳${due.toFixed(2)}</span></div>` : ""}
        <div class="signature">
          <div class="sig-item"><div class="sig-line">কর্মীর স্বাক্ষর</div></div>
          <div class="sig-item"><div class="sig-line">হিসাব বিভাগ</div></div>
          <div class="sig-item"><div class="sig-line">অনুমোদনকারী</div></div>
        </div>
      </div>
    `;
  };

  const slipStyles = `
    @page { size: A4; margin: 10mm; }
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'Segoe UI', sans-serif; color: #1a1a1a; font-size: 11px; }
    .slip { border: 2px solid #3b82f6; border-radius: 10px; padding: 16px 20px; max-width: 100%; height: calc(50vh - 10mm); max-height: 140mm; margin: 0 auto; overflow: hidden; page-break-inside: avoid; position: relative; }
    .copy-label { position: absolute; top: 8px; right: 12px; background: #f59e0b; color: white; padding: 2px 10px; border-radius: 4px; font-size: 9px; font-weight: 700; text-transform: uppercase; }
    .header { text-align: center; border-bottom: 1.5px solid #e5e7eb; padding-bottom: 8px; margin-bottom: 10px; }
    .company { font-size: 16px; font-weight: 800; color: #3b82f6; }
    .subtitle { font-size: 11px; color: #6b7280; margin-top: 2px; }
    .month-badge { display: inline-block; background: #3b82f6; color: white; padding: 2px 12px; border-radius: 20px; font-size: 10px; font-weight: 600; margin-top: 4px; }
    .emp-info { display: flex; justify-content: space-between; margin-bottom: 10px; padding: 8px; background: #f8fafc; border-radius: 6px; }
    .emp-label { font-size: 9px; color: #9ca3af; text-transform: uppercase; }
    .emp-value { font-size: 12px; font-weight: 600; color: #1f2937; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
    th { background: #f1f5f9; text-align: left; padding: 5px 10px; font-size: 10px; color: #64748b; border-bottom: 1.5px solid #e2e8f0; }
    td { padding: 5px 10px; border-bottom: 1px solid #f1f5f9; font-size: 11px; }
    td.amount { text-align: right; font-weight: 600; font-variant-numeric: tabular-nums; }
    .earning { color: #15803d; }
    .deduct { color: #dc2626; }
    .net-box { background: linear-gradient(135deg, #3b82f6, #6366f1); color: white; border-radius: 8px; padding: 8px 14px; display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; }
    .net-label { font-size: 11px; font-weight: 600; }
    .net-value { font-size: 18px; font-weight: 800; }
    .paid-box { background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 6px; padding: 5px 10px; display: flex; justify-content: space-between; font-size: 11px; margin-bottom: 4px; }
    .due-box { background: #fef2f2; border: 1px solid #fecaca; border-radius: 6px; padding: 5px 10px; display: flex; justify-content: space-between; font-size: 11px; font-weight: 600; color: #dc2626; }
    .signature { display: flex; justify-content: space-between; margin-top: 16px; }
    .sig-item { text-align: center; }
    .sig-line { border-top: 1.5px solid #374151; padding-top: 4px; margin-top: 20px; font-size: 9px; font-weight: 600; min-width: 90px; }
    .footer { text-align: center; margin-top: 8px; font-size: 8px; color: #9ca3af; }
    @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
  `;

  // Print individual salary slip (with office copy)
  const printSalarySlip = (emp: Employee) => {
    const item = sheetItems[emp.id];
    if (!item) return;
    const printedAt = format(new Date(), "dd/MM/yyyy HH:mm");

    const html = `
      <!DOCTYPE html>
      <html><head><meta charset="utf-8"><title>Salary Slip - ${emp.name}</title>
      <style>${slipStyles}</style></head>
      <body>
        ${generateSlipHtml(emp, item, false)}
        ${generateSlipHtml(emp, item, true)}
        <div class="footer">Generated by Quick-shopbd.com Salary System · ${printedAt}</div>
      </body></html>
    `;
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 400);
  };

  // Print ALL employees combined salary sheet
  const printAllSalarySheet = () => {
    const monthLabel = format(filterDate, "MMMM yyyy");
    const printedAt = format(new Date(), "dd/MM/yyyy HH:mm");

    const rows = activeEmployees.map((emp, idx) => {
      const item = sheetItems[emp.id];
      if (!item) return "";
      const effectiveSalary = calcEffectiveSalary(item.basic_salary, item.duty_days);
      const net = calcNetPayable(item);
      const existingItem = existingItems.find(i => i.employee_id === emp.id);
      const paidAmt = existingItem?.paid_amount || 0;
      const due = net - paidAmt;
      const thisMonthAdv = getThisMonthAdvance(emp.name);
      return `<tr>
        <td style="text-align:center">${idx + 1}</td>
        <td><strong>${emp.name}</strong>${emp.designation ? `<br><small style="color:#6b7280">${emp.designation}</small>` : ""}</td>
        <td style="text-align:center">${item.duty_days}</td>
        <td class="num">${effectiveSalary.toFixed(0)}</td>
        <td class="num">${item.bonus > 0 ? item.bonus.toFixed(0) : "—"}</td>
        <td class="num">${item.overtime > 0 ? item.overtime.toFixed(0) : "—"}</td>
        <td class="num">${item.commission > 0 ? item.commission.toFixed(0) : "—"}</td>
        <td class="num">${item.other_allowance > 0 ? item.other_allowance.toFixed(0) : "—"}</td>
        <td class="num">${(effectiveSalary + item.bonus + item.overtime + item.commission + item.other_allowance).toFixed(0)}</td>
        <td class="num ded">${item.deduction > 0 ? item.deduction.toFixed(0) : "—"}</td>
        <td class="num ded">${item.advance > 0 ? item.advance.toFixed(0) : "—"}${thisMonthAdv > 0 ? `<br><small>(এই মাস: ${thisMonthAdv.toFixed(0)})</small>` : ""}</td>
        <td class="num" style="font-weight:700;color:#2563eb">${net.toFixed(0)}</td>
        <td class="num" style="color:#15803d">${paidAmt > 0 ? paidAmt.toFixed(0) : "—"}</td>
        <td class="num" style="color:${due > 0 ? '#dc2626' : '#15803d'};font-weight:700">${due > 0 ? due.toFixed(0) : "✓"}</td>
        <td></td>
      </tr>`;
    }).join("");

    // Totals
    const totals = activeEmployees.reduce((acc, emp) => {
      const item = sheetItems[emp.id];
      if (!item) return acc;
      const eff = calcEffectiveSalary(item.basic_salary, item.duty_days);
      const net = calcNetPayable(item);
      const existingItem = existingItems.find(i => i.employee_id === emp.id);
      return {
        eff: acc.eff + eff, bonus: acc.bonus + item.bonus, ot: acc.ot + item.overtime,
        comm: acc.comm + item.commission, other: acc.other + item.other_allowance,
        gross: acc.gross + eff + item.bonus + item.overtime + item.commission + item.other_allowance,
        ded: acc.ded + item.deduction, adv: acc.adv + item.advance, net: acc.net + net,
        paid: acc.paid + (existingItem?.paid_amount || 0),
      };
    }, { eff: 0, bonus: 0, ot: 0, comm: 0, other: 0, gross: 0, ded: 0, adv: 0, net: 0, paid: 0 });
    const totalDue = totals.net - totals.paid;

    const html = `<!DOCTYPE html>
    <html><head><meta charset="utf-8"><title>Salary Sheet - ${monthLabel}</title>
    <style>
      @page { size: A4 landscape; margin: 8mm; }
      * { margin: 0; padding: 0; box-sizing: border-box; }
      body { font-family: 'Segoe UI', sans-serif; color: #1a1a1a; font-size: 10px; }
      .sheet-header { text-align: center; margin-bottom: 12px; }
      .sheet-header h1 { font-size: 18px; color: #3b82f6; font-weight: 800; }
      .sheet-header p { font-size: 12px; color: #6b7280; }
      .sheet-header .badge { display: inline-block; background: #3b82f6; color: white; padding: 3px 14px; border-radius: 20px; font-size: 11px; font-weight: 600; margin-top: 4px; }
      table { width: 100%; border-collapse: collapse; }
      th { background: #1e40af; color: white; padding: 6px 4px; font-size: 9px; text-align: center; white-space: nowrap; }
      td { padding: 5px 4px; border-bottom: 1px solid #e5e7eb; font-size: 10px; vertical-align: middle; }
      td.num { text-align: right; font-variant-numeric: tabular-nums; }
      td.ded { color: #dc2626; }
      tr:nth-child(even) { background: #f8fafc; }
      .total-row { background: #1e40af !important; color: white; font-weight: 700; }
      .total-row td { border: none; padding: 8px 4px; }
      .total-row td.num { color: white; }
      .footer { text-align: center; margin-top: 12px; font-size: 8px; color: #9ca3af; }
      .sig-row { display: flex; justify-content: space-between; margin-top: 30px; padding: 0 40px; }
      .sig-item { text-align: center; }
      .sig-line { border-top: 1.5px solid #374151; padding-top: 4px; margin-top: 30px; font-size: 10px; font-weight: 600; min-width: 100px; }
      @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
    </style></head>
    <body>
      <div class="sheet-header">
        <h1>Quick-shopbd.com</h1>
        <p>মাসিক বেতন শিট / Monthly Salary Sheet</p>
        <div class="badge">${monthLabel}</div>
      </div>
      <table>
        <thead><tr>
          <th>ক্র.</th><th>নাম</th><th>ডিউটি<br>ডেইজ</th><th>বেসিক<br>স্যালারি</th><th>বোনাস</th><th>ওভার<br>টাইম</th><th>কমিশন</th><th>অন্যান্য</th><th>মোট<br>আয়</th><th>কর্তন</th><th>অ্যাডভান্স</th><th>নেট<br>প্রদেয়</th><th>প্রদত্ত</th><th>বকেয়া</th><th>স্বাক্ষর</th>
        </tr></thead>
        <tbody>
          ${rows}
          <tr class="total-row">
            <td colspan="3" style="text-align:center"><strong>মোট</strong></td>
            <td class="num">${totals.eff.toFixed(0)}</td>
            <td class="num">${totals.bonus.toFixed(0)}</td>
            <td class="num">${totals.ot.toFixed(0)}</td>
            <td class="num">${totals.comm.toFixed(0)}</td>
            <td class="num">${totals.other.toFixed(0)}</td>
            <td class="num">${totals.gross.toFixed(0)}</td>
            <td class="num">${totals.ded.toFixed(0)}</td>
            <td class="num">${totals.adv.toFixed(0)}</td>
            <td class="num">${totals.net.toFixed(0)}</td>
            <td class="num">${totals.paid.toFixed(0)}</td>
            <td class="num">${totalDue > 0 ? totalDue.toFixed(0) : "✓"}</td>
            <td></td>
          </tr>
        </tbody>
      </table>
      <div class="sig-row">
        <div class="sig-item"><div class="sig-line">তৈরিকারী</div></div>
        <div class="sig-item"><div class="sig-line">হিসাব বিভাগ</div></div>
        <div class="sig-item"><div class="sig-line">অনুমোদনকারী</div></div>
      </div>
      <div class="footer">Generated by Quick-shopbd.com Salary System · ${printedAt}</div>
    </body></html>`;

    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 400);
  };

  const fmtTk = (v: number) => `৳${v.toLocaleString("bn-BD", { minimumFractionDigits: 2 })}`;

  // Grand totals
  const grandTotals = activeEmployees.reduce((acc, emp) => {
    const item = sheetItems[emp.id];
    if (!item) return acc;
    const effectiveSalary = calcEffectiveSalary(item.basic_salary, item.duty_days);
    const net = calcNetPayable(item);
    const existingItem = existingItems.find(i => i.employee_id === emp.id);
    return {
      basic: acc.basic + effectiveSalary,
      bonus: acc.bonus + item.bonus,
      overtime: acc.overtime + item.overtime,
      commission: acc.commission + item.commission,
      deduction: acc.deduction + item.deduction,
      advance: acc.advance + item.advance,
      other: acc.other + item.other_allowance,
      net: acc.net + net,
      paid: acc.paid + (existingItem?.paid_amount || 0),
    };
  }, { basic: 0, bonus: 0, overtime: 0, commission: 0, deduction: 0, advance: 0, other: 0, net: 0, paid: 0 });

  if (authLoading || roleLoading) return (
    <div className="min-h-screen mesh-bg flex items-center justify-center">
      <p className="text-muted-foreground">লোড হচ্ছে...</p>
    </div>
  );
  if (!user || !isAdmin) return null;

  const isFinalized = currentSheet?.status === "finalized";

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
            <Link to="/fund-flow" className="flex items-center gap-2 group">
              <ArrowLeft className="h-5 w-5 text-muted-foreground group-hover:text-primary transition-colors" />
              <div className="relative">
                <img src={logo} alt="Quick-Shop" className="h-8 w-8 relative z-10" />
                <div className="absolute inset-0 bg-primary/20 rounded-full blur-lg" />
              </div>
            </Link>
            <div className="flex items-center gap-2">
              <div className="relative p-1.5 rounded-xl bg-gradient-to-br from-primary/20 to-accent/20">
                <DollarSign className="h-5 w-5 text-primary" />
              </div>
              <h1 className="text-lg font-bold bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">স্যালারি শিট</h1>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-6 relative z-10 space-y-6">
        {/* Month filter */}
        <div className="flex items-center gap-2 flex-wrap">
          <Button size="icon" variant="outline" className="h-9 w-9 glass border-white/30"
            onClick={() => setFilterDate(d => new Date(d.getFullYear(), d.getMonth() - 1, 1))}>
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
              <Calendar mode="single" selected={filterDate} onSelect={d => d && setFilterDate(d)} initialFocus className="p-3 pointer-events-auto" />
            </PopoverContent>
          </Popover>
          <Button size="icon" variant="outline" className="h-9 w-9 glass border-white/30"
            onClick={() => setFilterDate(d => new Date(d.getFullYear(), d.getMonth() + 1, 1))}
            disabled={filterDate >= new Date(new Date().getFullYear(), new Date().getMonth(), 1)}>
            <ArrowLeft className="h-4 w-4 rotate-180" />
          </Button>
          {currentSheet && (
            <Badge variant={isFinalized ? "default" : "secondary"} className={cn(isFinalized ? "bg-success text-success-foreground" : "")}>
              {isFinalized ? "ফাইনালাইজড" : "ড্রাফট"}
            </Badge>
          )}
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="glass border-white/20">
            <TabsTrigger value="sheet" className="gap-2"><DollarSign className="h-3.5 w-3.5" /> স্যালারি শিট</TabsTrigger>
            <TabsTrigger value="history" className="gap-2"><History className="h-3.5 w-3.5" /> হিস্ট্রি ও বকেয়া</TabsTrigger>
            <TabsTrigger value="employees" className="gap-2"><Users className="h-3.5 w-3.5" /> এমপ্লয়ী</TabsTrigger>
          </TabsList>

          {/* ===== SALARY SHEET TAB ===== */}
          <TabsContent value="sheet" className="space-y-4">
            {activeEmployees.length === 0 ? (
              <Card className="glass border-white/20">
                <CardContent className="p-8 text-center">
                  <Users className="h-12 w-12 text-muted-foreground mx-auto mb-3" />
                  <p className="text-muted-foreground">প্রথমে এমপ্লয়ী যোগ করুন</p>
                  <Button className="mt-3" onClick={() => setActiveTab("employees")}>
                    <UserPlus className="h-4 w-4 mr-2" /> এমপ্লয়ী যোগ করুন
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <>
                {/* Summary Cards */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <Card className="glass border-white/20 card-hover">
                    <CardContent className="p-4">
                      <p className="text-xs text-muted-foreground">মোট বেসিক (ডিউটি অনুযায়ী)</p>
                      <p className="text-lg font-bold text-foreground">{fmtTk(grandTotals.basic)}</p>
                    </CardContent>
                  </Card>
                  <Card className="glass border-white/20 card-hover">
                    <CardContent className="p-4">
                      <p className="text-xs text-muted-foreground">মোট অ্যাডভান্স</p>
                      <p className="text-lg font-bold text-warning">{fmtTk(grandTotals.advance)}</p>
                    </CardContent>
                  </Card>
                  <Card className="glass border-white/20 card-hover">
                    <CardContent className="p-4">
                      <p className="text-xs text-muted-foreground">মোট নেট প্রদেয়</p>
                      <p className="text-lg font-bold text-primary">{fmtTk(grandTotals.net)}</p>
                    </CardContent>
                  </Card>
                  <Card className="glass border-white/20 card-hover">
                    <CardContent className="p-4">
                      <p className="text-xs text-muted-foreground">মোট প্রদত্ত</p>
                      <p className="text-lg font-bold text-success">{fmtTk(grandTotals.paid)}</p>
                    </CardContent>
                  </Card>
                </div>

                {/* Salary Table */}
                <Card className="glass border-white/20">
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <CardTitle className="text-base">
                        {format(filterDate, "MMMM yyyy")} — স্যালারি শিট
                      </CardTitle>
                      <div className="flex gap-2 flex-wrap">
                        <Button size="sm" variant="outline" className="gap-2 glass border-white/30" onClick={printAllSalarySheet}>
                          <FileText className="h-3.5 w-3.5" /> সকল প্রিন্ট
                        </Button>
                        {!isFinalized && (
                          <>
                            <Button size="sm" onClick={() => saveSalarySheet.mutate()} disabled={saveSalarySheet.isPending} className="gap-2 bg-gradient-to-r from-primary to-accent text-primary-foreground">
                              <Save className="h-3.5 w-3.5" /> সেভ করুন
                            </Button>
                            {currentSheet && (
                              <Button size="sm" variant="outline" className="gap-2 glass border-white/30" onClick={() => finalizeSheet.mutate()} disabled={finalizeSheet.isPending}>
                                ফাইনালাইজ
                              </Button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="p-0">
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="min-w-[120px]">নাম</TableHead>
                            <TableHead className="min-w-[90px]">বেসিক</TableHead>
                            <TableHead className="min-w-[70px]">ডিউটি ডেইজ</TableHead>
                            <TableHead className="min-w-[90px]">কার্যকর বেতন</TableHead>
                            <TableHead className="min-w-[80px]">বোনাস</TableHead>
                            <TableHead className="min-w-[80px]">ওভারটাইম</TableHead>
                            <TableHead className="min-w-[80px]">কমিশন</TableHead>
                            <TableHead className="min-w-[80px]">অন্যান্য</TableHead>
                            <TableHead className="min-w-[80px]">কর্তন</TableHead>
                            <TableHead className="min-w-[90px]">অ্যাডভান্স</TableHead>
                            <TableHead className="min-w-[70px]">এই মাস</TableHead>
                            <TableHead className="min-w-[100px]">নেট প্রদেয়</TableHead>
                            <TableHead className="min-w-[80px]">প্রদত্ত</TableHead>
                            <TableHead className="min-w-[60px]">অ্যাকশন</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {activeEmployees.map(emp => {
                            const item = sheetItems[emp.id];
                            if (!item) return null;
                            const effectiveSalary = calcEffectiveSalary(item.basic_salary, item.duty_days);
                            const net = calcNetPayable(item);
                            const existingItem = existingItems.find(i => i.employee_id === emp.id);
                            const paidAmt = existingItem?.paid_amount || 0;
                            const isPaid = existingItem?.is_paid || false;
                            const thisMonthAdv = getThisMonthAdvance(emp.name);

                            return (
                              <TableRow key={emp.id}>
                                <TableCell className="font-medium">
                                  <div>{emp.name}</div>
                                  {emp.designation && <div className="text-xs text-muted-foreground">{emp.designation}</div>}
                                </TableCell>
                                <TableCell>
                                  <Input type="number" value={item.basic_salary || ""} onChange={e => updateSheetItem(emp.id, "basic_salary", Number(e.target.value))} disabled={isFinalized} className="h-8 w-20 text-xs bg-white/50" />
                                </TableCell>
                                <TableCell>
                                  <div className="flex items-center gap-1">
                                    <Input type="number" value={item.duty_days || ""} onChange={e => updateSheetItem(emp.id, "duty_days", Number(e.target.value))} disabled={isFinalized} className="h-8 w-14 text-xs bg-white/50" min={0} max={31} />
                                    <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" onClick={() => setAttendanceEmp(emp)} title="অ্যাটেন্ডেন্স ক্যালেন্ডার">
                                      <CalendarDays className="h-3.5 w-3.5 text-primary" />
                                    </Button>
                                  </div>
                                </TableCell>
                                <TableCell>
                                  <span className="text-sm font-semibold text-foreground">{fmtTk(effectiveSalary)}</span>
                                </TableCell>
                                <TableCell>
                                  <Input type="number" value={item.bonus || ""} onChange={e => updateSheetItem(emp.id, "bonus", Number(e.target.value))} disabled={isFinalized} className="h-8 w-20 text-xs bg-white/50" />
                                </TableCell>
                                <TableCell>
                                  <Input type="number" value={item.overtime || ""} onChange={e => updateSheetItem(emp.id, "overtime", Number(e.target.value))} disabled={isFinalized} className="h-8 w-20 text-xs bg-white/50" />
                                </TableCell>
                                <TableCell>
                                  <Input type="number" value={item.commission || ""} onChange={e => updateSheetItem(emp.id, "commission", Number(e.target.value))} disabled={isFinalized} className="h-8 w-20 text-xs bg-white/50" />
                                </TableCell>
                                <TableCell>
                                  <Input type="number" value={item.other_allowance || ""} onChange={e => updateSheetItem(emp.id, "other_allowance", Number(e.target.value))} disabled={isFinalized} className="h-8 w-20 text-xs bg-white/50" />
                                </TableCell>
                                <TableCell>
                                  <Input type="number" value={item.deduction || ""} onChange={e => updateSheetItem(emp.id, "deduction", Number(e.target.value))} disabled={isFinalized} className="h-8 w-20 text-xs bg-white/50" />
                                </TableCell>
                                <TableCell>
                                  <Input type="number" value={item.advance || ""} onChange={e => updateSheetItem(emp.id, "advance", Number(e.target.value))} disabled={isFinalized} className="h-8 w-20 text-xs bg-white/50" />
                                </TableCell>
                                <TableCell>
                                  <span className="text-xs text-muted-foreground">{thisMonthAdv > 0 ? fmtTk(thisMonthAdv) : "—"}</span>
                                </TableCell>
                                <TableCell>
                                  <span className={cn("text-sm font-bold", net >= 0 ? "text-primary" : "text-destructive")}>{fmtTk(net)}</span>
                                </TableCell>
                                <TableCell>
                                  {isPaid ? (
                                    <Badge variant="default" className="bg-success text-success-foreground text-xs">✓ {fmtTk(paidAmt)}</Badge>
                                  ) : currentSheet && isFinalized ? (
                                    <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => {
                                      if (existingItem) markPaid.mutate({ itemId: existingItem.id, amount: net });
                                    }}>
                                      পে করুন
                                    </Button>
                                  ) : <span className="text-xs text-muted-foreground">—</span>}
                                </TableCell>
                                <TableCell>
                                  <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => printSalarySlip(emp)}>
                                    <Printer className="h-3.5 w-3.5" />
                                  </Button>
                                </TableCell>
                              </TableRow>
                            );
                          })}
                          {/* Totals row */}
                          <TableRow className="bg-muted/30 font-bold">
                            <TableCell>মোট</TableCell>
                            <TableCell></TableCell>
                            <TableCell></TableCell>
                            <TableCell>{fmtTk(grandTotals.basic)}</TableCell>
                            <TableCell>{fmtTk(grandTotals.bonus)}</TableCell>
                            <TableCell>{fmtTk(grandTotals.overtime)}</TableCell>
                            <TableCell>{fmtTk(grandTotals.commission)}</TableCell>
                            <TableCell>{fmtTk(grandTotals.other)}</TableCell>
                            <TableCell className="text-destructive">{fmtTk(grandTotals.deduction)}</TableCell>
                            <TableCell className="text-warning">{fmtTk(grandTotals.advance)}</TableCell>
                            <TableCell></TableCell>
                            <TableCell className="text-primary">{fmtTk(grandTotals.net)}</TableCell>
                            <TableCell className="text-success">{fmtTk(grandTotals.paid)}</TableCell>
                            <TableCell></TableCell>
                          </TableRow>
                        </TableBody>
                      </Table>
                    </div>
                  </CardContent>
                </Card>
              </>
            )}
          </TabsContent>

          {/* ===== HISTORY & DUES TAB ===== */}
          <TabsContent value="history" className="space-y-6">
            {/* Per-employee dues summary */}
            <Card className="glass border-white/20">
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 text-destructive" /> বকেয়া তালিকা
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>এমপ্লয়ী</TableHead>
                        <TableHead>মাস</TableHead>
                        <TableHead>নেট প্রদেয়</TableHead>
                        <TableHead>প্রদত্ত</TableHead>
                        <TableHead>বকেয়া</TableHead>
                        <TableHead>স্ট্যাটাস</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(() => {
                        const dueItems = allSheetItems
                          .filter(item => !item.is_paid && item.net_payable > 0)
                          .map(item => {
                            const sheet = allSheets.find(s => s.id === item.sheet_id);
                            const emp = employees.find(e => e.id === item.employee_id);
                            const due = item.net_payable - item.paid_amount;
                            return { ...item, sheet, emp, due };
                          })
                          .filter(item => item.due > 0 && item.emp && item.sheet)
                          .sort((a, b) => (b.sheet?.sheet_month || "").localeCompare(a.sheet?.sheet_month || ""));

                        if (dueItems.length === 0) {
                          return (
                            <TableRow>
                              <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                                কোনো বকেয়া নেই 🎉
                              </TableCell>
                            </TableRow>
                          );
                        }

                        return dueItems.map(item => (
                          <TableRow key={item.id}>
                            <TableCell className="font-medium">
                              <div>{item.emp!.name}</div>
                              {item.emp!.designation && <div className="text-xs text-muted-foreground">{item.emp!.designation}</div>}
                            </TableCell>
                            <TableCell>{item.sheet ? format(new Date(item.sheet.sheet_month + "T00:00:00"), "MMMM yyyy") : "—"}</TableCell>
                            <TableCell>{fmtTk(item.net_payable)}</TableCell>
                            <TableCell>{item.paid_amount > 0 ? fmtTk(item.paid_amount) : "—"}</TableCell>
                            <TableCell className="text-destructive font-bold">{fmtTk(item.due)}</TableCell>
                            <TableCell>
                              <Badge variant="destructive" className="text-xs">বকেয়া</Badge>
                            </TableCell>
                          </TableRow>
                        ));
                      })()}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>

            {/* Monthly payment history */}
            <Card className="glass border-white/20">
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <History className="h-4 w-4 text-primary" /> মাসিক পেমেন্ট হিস্ট্রি
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>মাস</TableHead>
                        <TableHead>স্ট্যাটাস</TableHead>
                        <TableHead>কর্মী সংখ্যা</TableHead>
                        <TableHead>মোট প্রদেয়</TableHead>
                        <TableHead>মোট প্রদত্ত</TableHead>
                        <TableHead>বকেয়া</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {allSheets.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                            কোনো স্যালারি শিট নেই
                          </TableCell>
                        </TableRow>
                      ) : allSheets.map(sheet => {
                        const items = allSheetItems.filter(i => i.sheet_id === sheet.id);
                        const totalNet = items.reduce((s, i) => s + i.net_payable, 0);
                        const totalPaid = items.reduce((s, i) => s + i.paid_amount, 0);
                        const totalDue = totalNet - totalPaid;
                        const paidCount = items.filter(i => i.is_paid).length;

                        return (
                          <TableRow key={sheet.id} className="cursor-pointer hover:bg-muted/50" onClick={() => { setFilterDate(new Date(sheet.sheet_month + "T00:00:00")); setActiveTab("sheet"); }}>
                            <TableCell className="font-medium">{format(new Date(sheet.sheet_month + "T00:00:00"), "MMMM yyyy")}</TableCell>
                            <TableCell>
                              <Badge variant={sheet.status === "finalized" ? "default" : "secondary"} className={cn(sheet.status === "finalized" ? "bg-success text-success-foreground" : "", "text-xs")}>
                                {sheet.status === "finalized" ? "ফাইনালাইজড" : "ড্রাফট"}
                              </Badge>
                            </TableCell>
                            <TableCell>{items.length} জন ({paidCount} পেড)</TableCell>
                            <TableCell>{fmtTk(totalNet)}</TableCell>
                            <TableCell className="text-success font-medium">{fmtTk(totalPaid)}</TableCell>
                            <TableCell className={cn("font-bold", totalDue > 0 ? "text-destructive" : "text-success")}>
                              {totalDue > 0 ? fmtTk(totalDue) : "✓ সম্পূর্ণ পেড"}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>

            {/* Per-employee total history */}
            <Card className="glass border-white/20">
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <Users className="h-4 w-4 text-accent" /> কর্মী-ভিত্তিক সামারি
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>এমপ্লয়ী</TableHead>
                        <TableHead>মোট মাস</TableHead>
                        <TableHead>মোট আয়</TableHead>
                        <TableHead>মোট অ্যাডভান্স</TableHead>
                        <TableHead>মোট প্রদেয়</TableHead>
                        <TableHead>মোট প্রদত্ত</TableHead>
                        <TableHead>মোট বকেয়া</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {employees.filter(e => e.is_active).map(emp => {
                        const empItems = allSheetItems.filter(i => i.employee_id === emp.id);
                        if (empItems.length === 0) return null;
                        const totalGross = empItems.reduce((s, i) => s + i.basic_salary + i.bonus + i.overtime + (i.commission || 0) + i.other_allowance, 0);
                        const totalAdv = empItems.reduce((s, i) => s + i.advance, 0);
                        const totalNet = empItems.reduce((s, i) => s + i.net_payable, 0);
                        const totalPaid = empItems.reduce((s, i) => s + i.paid_amount, 0);
                        const totalDue = totalNet - totalPaid;

                        return (
                          <TableRow key={emp.id}>
                            <TableCell className="font-medium">
                              <div>{emp.name}</div>
                              {emp.designation && <div className="text-xs text-muted-foreground">{emp.designation}</div>}
                            </TableCell>
                            <TableCell>{empItems.length} মাস</TableCell>
                            <TableCell>{fmtTk(totalGross)}</TableCell>
                            <TableCell className="text-warning">{fmtTk(totalAdv)}</TableCell>
                            <TableCell>{fmtTk(totalNet)}</TableCell>
                            <TableCell className="text-success">{fmtTk(totalPaid)}</TableCell>
                            <TableCell className={cn("font-bold", totalDue > 0 ? "text-destructive" : "text-success")}>
                              {totalDue > 0 ? fmtTk(totalDue) : "✓"}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ===== EMPLOYEES TAB ===== */}
          <TabsContent value="employees" className="space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="text-base font-semibold text-foreground">এমপ্লয়ী তালিকা ({employees.length})</h2>
              <Button onClick={() => { resetEmpForm(); setEmpDialogOpen(true); }} className="gap-2 bg-gradient-to-r from-primary to-accent text-primary-foreground">
                <UserPlus className="h-4 w-4" /> নতুন এমপ্লয়ী
              </Button>
            </div>

            <div className="grid gap-3">
              {employees.map(emp => (
                <Card key={emp.id} className={cn("glass border-white/20 card-hover", !emp.is_active && "opacity-50")}>
                  <CardContent className="p-4 flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-foreground">{emp.name}</span>
                        {!emp.is_active && <Badge variant="secondary" className="text-xs">নিষ্ক্রিয়</Badge>}
                      </div>
                      {emp.designation && <p className="text-xs text-muted-foreground">{emp.designation}</p>}
                      <p className="text-sm text-primary font-medium mt-1">বেসিক: {fmtTk(emp.basic_salary)}</p>
                    </div>
                    <div className="flex gap-1">
                      <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => openEditEmp(emp)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => toggleEmployeeActive.mutate(emp)}>
                        {emp.is_active ? <Trash2 className="h-3.5 w-3.5 text-destructive" /> : <Plus className="h-3.5 w-3.5 text-success" />}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
              {employees.length === 0 && (
                <Card className="glass border-white/20">
                  <CardContent className="p-8 text-center text-muted-foreground">
                    কোনো এমপ্লয়ী নেই। নতুন এমপ্লয়ী যোগ করুন।
                  </CardContent>
                </Card>
              )}
            </div>
          </TabsContent>
        </Tabs>
      </main>

      {/* Employee Dialog */}
      <Dialog open={empDialogOpen} onOpenChange={setEmpDialogOpen}>
        <DialogContent className="glass-strong border-white/20">
          <DialogHeader>
            <DialogTitle>{editingEmp ? "এমপ্লয়ী এডিট" : "নতুন এমপ্লয়ী যোগ করুন"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium text-foreground">নাম *</label>
              <Input value={empName} onChange={e => setEmpName(e.target.value)} placeholder="এমপ্লয়ীর নাম" className="mt-1 bg-white/50" />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">পদবী</label>
              <Input value={empDesignation} onChange={e => setEmpDesignation(e.target.value)} placeholder="যেমন: ডেলিভারি ম্যান" className="mt-1 bg-white/50" />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">বেসিক স্যালারি *</label>
              <Input type="number" value={empBasicSalary} onChange={e => setEmpBasicSalary(e.target.value)} placeholder="0" className="mt-1 bg-white/50" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEmpDialogOpen(false)} className="glass border-white/30">বাতিল</Button>
            <Button onClick={() => addEmployeeMutation.mutate()} disabled={!empName.trim() || addEmployeeMutation.isPending} className="bg-gradient-to-r from-primary to-accent text-primary-foreground">
              {editingEmp ? "আপডেট" : "যোগ করুন"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Attendance Calendar Dialog */}
      <Dialog open={!!attendanceEmp} onOpenChange={(open) => !open && setAttendanceEmp(null)}>
        <DialogContent className="glass-strong border-white/20 max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CalendarDays className="h-5 w-5 text-primary" />
              অ্যাটেন্ডেন্স — {attendanceEmp?.name}
            </DialogTitle>
          </DialogHeader>
          {attendanceEmp && (
            <AttendanceCalendar
              employeeId={attendanceEmp.id}
              employeeName={attendanceEmp.name}
              month={filterDate}
              userId={user?.id}
              onDutyDaysChange={(days) => updateSheetItem(attendanceEmp.id, "duty_days", days)}
            />
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setAttendanceEmp(null)} className="glass border-white/30">বন্ধ করুন</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default SalarySheetPage;
