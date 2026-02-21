import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameDay, getDay } from "date-fns";
import { bn } from "date-fns/locale";
import { Check, X, Minus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";

interface AttendanceCalendarProps {
  employeeId: string;
  employeeName: string;
  month: Date;
  userId?: string;
  onDutyDaysChange?: (days: number) => void;
}

type AttendanceStatus = "present" | "absent" | "half_day" | "leave";

const statusConfig: Record<AttendanceStatus, { label: string; color: string; icon: React.ReactNode; bg: string }> = {
  present: { label: "উপস্থিত", color: "text-emerald-600", icon: <Check className="h-3 w-3" />, bg: "bg-emerald-100 dark:bg-emerald-900/30 border-emerald-300 dark:border-emerald-700" },
  absent: { label: "অনুপস্থিত", color: "text-red-600", icon: <X className="h-3 w-3" />, bg: "bg-red-100 dark:bg-red-900/30 border-red-300 dark:border-red-700" },
  half_day: { label: "হাফ ডে", color: "text-amber-600", icon: <Minus className="h-3 w-3" />, bg: "bg-amber-100 dark:bg-amber-900/30 border-amber-300 dark:border-amber-700" },
  leave: { label: "ছুটি", color: "text-blue-600", icon: <Minus className="h-3 w-3" />, bg: "bg-blue-100 dark:bg-blue-900/30 border-blue-300 dark:border-blue-700" },
};

const dayNames = ["রবি", "সোম", "মঙ্গল", "বুধ", "বৃহ", "শুক্র", "শনি"];

export const AttendanceCalendar = ({ employeeId, employeeName, month, userId, onDutyDaysChange }: AttendanceCalendarProps) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [selectedStatus, setSelectedStatus] = useState<AttendanceStatus>("present");

  const monthStart = startOfMonth(month);
  const monthEnd = endOfMonth(month);
  const daysInMonth = eachDayOfInterval({ start: monthStart, end: monthEnd });
  const firstDayOfWeek = getDay(monthStart);

  const { data: attendance = [] } = useQuery({
    queryKey: ["attendance", employeeId, format(month, "yyyy-MM")],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("employee_attendance")
        .select("*")
        .eq("employee_id", employeeId)
        .gte("attendance_date", format(monthStart, "yyyy-MM-dd"))
        .lte("attendance_date", format(monthEnd, "yyyy-MM-dd"));
      if (error) throw error;
      return data || [];
    },
  });

  // Calculate duty days
  const dutyDays = attendance.reduce((sum, a) => {
    if (a.status === "present") return sum + 1;
    if (a.status === "half_day") return sum + 0.5;
    return sum;
  }, 0);

  // Notify parent when duty days change
  useEffect(() => {
    if (onDutyDaysChange) onDutyDaysChange(dutyDays);
  }, [dutyDays, onDutyDaysChange]);

  const toggleAttendance = useMutation({
    mutationFn: async (date: Date) => {
      const dateStr = format(date, "yyyy-MM-dd");
      const existing = attendance.find(a => a.attendance_date === dateStr);

      if (existing) {
        if (existing.status === selectedStatus) {
          // Remove if same status clicked
          const { error } = await supabase.from("employee_attendance").delete().eq("id", existing.id);
          if (error) throw error;
        } else {
          // Update status
          const { error } = await supabase.from("employee_attendance").update({ status: selectedStatus }).eq("id", existing.id);
          if (error) throw error;
        }
      } else {
        // Insert new
        const { error } = await supabase.from("employee_attendance").insert({
          employee_id: employeeId,
          attendance_date: dateStr,
          status: selectedStatus,
          created_by: userId,
        });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["attendance", employeeId, format(month, "yyyy-MM")] });
    },
    onError: () => toast({ title: "সমস্যা হয়েছে", variant: "destructive" }),
  });

  // Mark all remaining days as present
  const markAllPresent = useMutation({
    mutationFn: async () => {
      const today = new Date();
      const unmarkedDays = daysInMonth.filter(d => {
        if (d > today) return false;
        const dateStr = format(d, "yyyy-MM-dd");
        return !attendance.find(a => a.attendance_date === dateStr);
      });

      if (unmarkedDays.length === 0) return;

      const records = unmarkedDays.map(d => ({
        employee_id: employeeId,
        attendance_date: format(d, "yyyy-MM-dd"),
        status: "present" as const,
        created_by: userId,
      }));

      const { error } = await supabase.from("employee_attendance").insert(records);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["attendance", employeeId, format(month, "yyyy-MM")] });
      toast({ title: "✅ সব দিন উপস্থিত চিহ্নিত হয়েছে" });
    },
  });

  const getDateStatus = (date: Date): AttendanceStatus | null => {
    const dateStr = format(date, "yyyy-MM-dd");
    const record = attendance.find(a => a.attendance_date === dateStr);
    return record ? (record.status as AttendanceStatus) : null;
  };

  const presentCount = attendance.filter(a => a.status === "present").length;
  const absentCount = attendance.filter(a => a.status === "absent").length;
  const halfDayCount = attendance.filter(a => a.status === "half_day").length;
  const leaveCount = attendance.filter(a => a.status === "leave").length;

  return (
    <div className="space-y-3">
      {/* Status selector */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-xs text-muted-foreground">মার্ক করুন:</span>
        {(Object.keys(statusConfig) as AttendanceStatus[]).map(status => (
          <Button
            key={status}
            size="sm"
            variant={selectedStatus === status ? "default" : "outline"}
            className={cn("h-7 text-xs gap-1", selectedStatus === status ? "" : "glass border-white/30")}
            onClick={() => setSelectedStatus(status)}
          >
            {statusConfig[status].icon}
            {statusConfig[status].label}
          </Button>
        ))}
        <Button size="sm" variant="outline" className="h-7 text-xs glass border-white/30 ml-auto" onClick={() => markAllPresent.mutate()} disabled={markAllPresent.isPending}>
          সব উপস্থিত
        </Button>
      </div>

      {/* Calendar grid */}
      <div className="grid grid-cols-7 gap-1">
        {dayNames.map(d => (
          <div key={d} className="text-center text-[10px] font-semibold text-muted-foreground py-1">{d}</div>
        ))}
        {/* Empty cells for offset */}
        {Array.from({ length: firstDayOfWeek }).map((_, i) => (
          <div key={`empty-${i}`} />
        ))}
        {daysInMonth.map(day => {
          const status = getDateStatus(day);
          const isToday = isSameDay(day, new Date());
          const isFuture = day > new Date();
          const isFriday = getDay(day) === 5;

          return (
            <button
              key={day.toISOString()}
              onClick={() => !isFuture && toggleAttendance.mutate(day)}
              disabled={isFuture || toggleAttendance.isPending}
              className={cn(
                "relative h-9 rounded-md border text-xs font-medium transition-all",
                isFuture && "opacity-30 cursor-not-allowed",
                isToday && "ring-2 ring-primary ring-offset-1",
                isFriday && !status && "bg-muted/50 border-muted-foreground/20",
                status ? statusConfig[status].bg : "border-border hover:border-primary/50 hover:bg-muted/30",
              )}
            >
              <span className={cn("block", status && statusConfig[status].color)}>
                {format(day, "d")}
              </span>
              {status && (
                <span className={cn("absolute bottom-0.5 left-1/2 -translate-x-1/2", statusConfig[status].color)}>
                  {statusConfig[status].icon}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Summary */}
      <div className="flex items-center gap-3 flex-wrap text-xs">
        <Badge variant="outline" className="bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 border-emerald-200">
          উপস্থিত: {presentCount}
        </Badge>
        <Badge variant="outline" className="bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400 border-red-200">
          অনুপস্থিত: {absentCount}
        </Badge>
        <Badge variant="outline" className="bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-400 border-amber-200">
          হাফ ডে: {halfDayCount}
        </Badge>
        <Badge variant="outline" className="bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-400 border-blue-200">
          ছুটি: {leaveCount}
        </Badge>
        <Badge variant="default" className="bg-primary ml-auto">
          ডিউটি ডেইজ: {dutyDays}
        </Badge>
      </div>
    </div>
  );
};
