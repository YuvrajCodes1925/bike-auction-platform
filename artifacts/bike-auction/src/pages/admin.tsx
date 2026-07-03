import { useGetAdminStats, useListUsers, useListAllAuctionsAdmin, useUpdateUserRole, getGetAdminStatsQueryKey, getListUsersQueryKey, getListAllAuctionsAdminQueryKey, UserRoleUpdateRole } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { isAuthenticated, getUser, clearAuth } from "@/lib/auth";
import { useLocation, Link } from "wouter";
import { formatDistanceToNow } from "date-fns";
import { useState } from "react";

export function Admin() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const currentUser = getUser();
  const updateRoleMutation = useUpdateUserRole();
  const [activeTab, setActiveTab] = useState<"overview" | "users" | "auctions">("overview");

  const { data: stats, isLoading: statsLoading } = useGetAdminStats({
    query: { enabled: currentUser?.role === "admin", queryKey: getGetAdminStatsQueryKey() },
  });
  const { data: users } = useListUsers({
    query: { enabled: currentUser?.role === "admin" && activeTab === "users", queryKey: getListUsersQueryKey() },
  });
  const { data: auctions } = useListAllAuctionsAdmin({
    query: { enabled: currentUser?.role === "admin" && activeTab === "auctions", queryKey: getListAllAuctionsAdminQueryKey() },
  });

  if (!isAuthenticated() || currentUser?.role !== "admin") {
    return (
      <div className="text-center py-32">
        <h2 className="text-3xl font-black uppercase">Access Denied</h2>
        <p className="text-muted-foreground mt-2">Admin access required.</p>
      </div>
    );
  }

  const handleRoleChange = (userId: number, role: string) => {
    updateRoleMutation.mutate({ id: userId, data: { role: role as UserRoleUpdateRole } }, {
      onSuccess: () => {
        toast({ title: "Role updated" });
        queryClient.invalidateQueries({ queryKey: getListUsersQueryKey() });
      },
      onError: (err) => toast({ title: "Error", description: err.message, variant: "destructive" }),
    });
  };

  const handleLogout = () => {
    clearAuth();
    setLocation("/login");
  };

  const tabs = [
    { key: "overview" as const, label: "Overview" },
    { key: "users" as const, label: "Users" },
    { key: "auctions" as const, label: "Auctions" },
  ];

  return (
    <div className="space-y-8">
      <div className="flex justify-between items-start border-b-2 border-primary pb-4">
        <div>
          <h1 className="text-4xl font-black uppercase tracking-tighter">Admin Dashboard</h1>
          <p className="text-muted-foreground">Velocity Auctions control center</p>
        </div>
        <Button variant="outline" onClick={handleLogout} className="rounded-none font-bold uppercase">
          Logout
        </Button>
      </div>

      <div className="flex gap-1 border-b">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`px-6 py-3 text-sm font-black uppercase tracking-wide transition-colors ${activeTab === tab.key ? "border-b-2 border-primary text-primary" : "text-muted-foreground hover:text-foreground"}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "overview" && (
        <div className="space-y-8">
          {statsLoading ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
              {[1,2,3,4,5,6].map((i) => <Skeleton key={i} className="h-24 w-full" />)}
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
              {[
                { label: "Users", value: stats?.totalUsers ?? 0, color: "" },
                { label: "Bikes", value: stats?.totalBikes ?? 0, color: "" },
                { label: "Auctions", value: stats?.totalAuctions ?? 0, color: "" },
                { label: "Active Now", value: stats?.activeAuctions ?? 0, color: "text-green-500" },
                { label: "Total Bids", value: stats?.totalBids ?? 0, color: "" },
                { label: "Revenue", value: `$${(stats?.totalRevenue ?? 0).toFixed(0)}`, color: "text-primary" },
              ].map((stat) => (
                <div key={stat.label} className="border bg-card p-4">
                  <p className="text-[10px] font-black uppercase text-muted-foreground mb-1">{stat.label}</p>
                  <p className={`text-3xl font-black font-mono ${stat.color}`}>{stat.value}</p>
                </div>
              ))}
            </div>
          )}

          <div className="border bg-card p-6 space-y-4">
            <h2 className="text-lg font-black uppercase">Recent Activity</h2>
            <Separator />
            {stats?.recentActivity?.length === 0 ? (
              <p className="text-muted-foreground text-sm text-center py-4">No recent activity.</p>
            ) : (
              <div className="space-y-2">
                {stats?.recentActivity?.map((item) => (
                  <div key={item.id} className="flex justify-between items-center p-2 text-sm border-b last:border-0">
                    <div className="flex items-center gap-3">
                      <span className="px-2 py-0.5 text-[10px] font-black uppercase bg-primary/10 text-primary">{item.type}</span>
                      <span>{item.description}</span>
                    </div>
                    <span className="text-xs text-muted-foreground font-mono">
                      {formatDistanceToNow(new Date(item.createdAt), { addSuffix: true })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === "users" && (
        <div className="space-y-4">
          <div className="border bg-card overflow-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="text-left p-3 font-black uppercase text-xs text-muted-foreground">ID</th>
                  <th className="text-left p-3 font-black uppercase text-xs text-muted-foreground">Name</th>
                  <th className="text-left p-3 font-black uppercase text-xs text-muted-foreground">Email</th>
                  <th className="text-left p-3 font-black uppercase text-xs text-muted-foreground">Role</th>
                  <th className="text-left p-3 font-black uppercase text-xs text-muted-foreground">Joined</th>
                  <th className="text-left p-3 font-black uppercase text-xs text-muted-foreground">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users?.map((user) => (
                  <tr key={user.id} className="border-b hover:bg-muted/30 transition-colors">
                    <td className="p-3 font-mono text-muted-foreground">#{user.id}</td>
                    <td className="p-3 font-bold">{user.name}</td>
                    <td className="p-3 text-muted-foreground">{user.email}</td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 text-[10px] font-black uppercase ${user.role === "admin" ? "bg-primary text-white" : user.role === "seller" ? "bg-zinc-800 text-white" : "bg-zinc-200 text-zinc-900"}`}>
                        {user.role}
                      </span>
                    </td>
                    <td className="p-3 text-muted-foreground font-mono text-xs">
                      {formatDistanceToNow(new Date(user.createdAt), { addSuffix: true })}
                    </td>
                    <td className="p-3">
                      <div className="flex gap-2">
                        {["buyer", "seller", "admin"].filter((r) => r !== user.role).map((role) => (
                          <button
                            key={role}
                            onClick={() => handleRoleChange(user.id, role)}
                            disabled={updateRoleMutation.isPending}
                            className="text-[10px] font-black uppercase px-2 py-1 border hover:border-primary hover:text-primary transition-colors"
                          >
                            Make {role}
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === "auctions" && (
        <div className="border bg-card overflow-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/50">
                <th className="text-left p-3 font-black uppercase text-xs text-muted-foreground">ID</th>
                <th className="text-left p-3 font-black uppercase text-xs text-muted-foreground">Bike</th>
                <th className="text-left p-3 font-black uppercase text-xs text-muted-foreground">Current Price</th>
                <th className="text-left p-3 font-black uppercase text-xs text-muted-foreground">Bids</th>
                <th className="text-left p-3 font-black uppercase text-xs text-muted-foreground">Status</th>
                <th className="text-left p-3 font-black uppercase text-xs text-muted-foreground">Ends</th>
                <th className="text-left p-3 font-black uppercase text-xs text-muted-foreground">Actions</th>
              </tr>
            </thead>
            <tbody>
              {auctions?.map((auction) => (
                <tr key={auction.id} className="border-b hover:bg-muted/30 transition-colors">
                  <td className="p-3 font-mono text-muted-foreground">#{auction.id}</td>
                  <td className="p-3 font-bold">{auction.bike?.title ?? `Bike #${auction.bikeId}`}</td>
                  <td className="p-3 font-mono font-bold text-primary">${typeof auction.currentPrice === "number" ? auction.currentPrice.toFixed(2) : auction.currentPrice}</td>
                  <td className="p-3 font-mono">{auction.bidCount}</td>
                  <td className="p-3">
                    <span className={`px-2 py-0.5 text-[10px] font-black uppercase ${auction.status === "active" ? "bg-green-600 text-white" : auction.status === "upcoming" ? "bg-yellow-500 text-black" : "bg-zinc-600 text-white"}`}>
                      {auction.status}
                    </span>
                  </td>
                  <td className="p-3 text-muted-foreground font-mono text-xs">
                    {formatDistanceToNow(new Date(auction.endTime), { addSuffix: true })}
                  </td>
                  <td className="p-3">
                    <Link href={`/auctions/${auction.id}`} className="text-xs font-bold text-primary hover:underline uppercase">
                      View
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
