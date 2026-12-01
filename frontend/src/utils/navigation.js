
import {
  LayoutDashboard,
  Map,
  Bot,
  CalendarDays,
  House,
  Leaf,
  ChartNoAxesCombined,
  Settings
} from "lucide-react";

export const navigation = [
  { name: "Dashboard", path: "/", icon: LayoutDashboard },
  { name: "Live AQI Map", path: "/map", icon: Map },
  { name: "AI Assistant", path: "/assistant", icon: Bot },
  { name: "Daily Planner", path: "/planner", icon: CalendarDays },
  { name: "Indoor Air", path: "/indoor", icon: House },
  { name: "Eco Impact", path: "/eco", icon: Leaf },
  { name: "Analytics", path: "/analytics", icon: ChartNoAxesCombined },
  { name: "Settings", path: "/settings", icon: Settings }
];
