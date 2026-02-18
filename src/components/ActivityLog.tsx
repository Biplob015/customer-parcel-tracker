import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { Clock, User, FileText } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

interface ActivityItem {
  id: string;
  user_id: string | null;
  action_type: string;
  note_id: string | null;
  details: string | null;
  created_at: string;
}

const actionLabels: Record<string, string> = {
  create: "নোট তৈরি",
  edit: "নোট এডিট",
  status_change: "স্ট্যাটাস পরিবর্তন",
  delete: "নোট ডিলিট",
};

const actionColors: Record<string, string> = {
  create: "text-success",
  edit: "text-primary",
  status_change: "text-warning",
  delete: "text-destructive",
};

export const ActivityLog = () => {
  const { data: activities = [], isLoading } = useQuery({
    queryKey: ["activity-log"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("activity_log")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data as ActivityItem[];
    },
  });

  const { data: profiles = {} } = useQuery({
    queryKey: ["all-profiles"],
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("id, name");
      if (error) throw error;
      const map: Record<string, string> = {};
      data?.forEach((p) => { map[p.id] = p.name; });
      return map;
    },
  });

  if (isLoading) {
    return <p className="text-center text-muted-foreground py-8">লোড হচ্ছে...</p>;
  }

  if (activities.length === 0) {
    return <p className="text-center text-muted-foreground py-8">কোনো অ্যাক্টিভিটি নেই</p>;
  }

  return (
    <div className="space-y-3">
      {activities.map((activity) => (
        <Card key={activity.id} className="glass border-white/30">
          <CardContent className="p-3 space-y-1">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className={`h-3.5 w-3.5 ${actionColors[activity.action_type] || "text-foreground"}`} />
                <span className={`text-sm font-medium ${actionColors[activity.action_type] || ""}`}>
                  {actionLabels[activity.action_type] || activity.action_type}
                </span>
              </div>
              <span className="text-xs text-muted-foreground flex items-center gap-1">
                <Clock className="h-3 w-3" />
                {format(new Date(activity.created_at), "dd MMM, hh:mm a")}
              </span>
            </div>
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <User className="h-3 w-3" />
              {activity.user_id ? (profiles[activity.user_id] || "অজানা ইউজার") : "সিস্টেম"}
            </div>
            {activity.details && (
              <p className="text-xs text-muted-foreground">{activity.details}</p>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
};
