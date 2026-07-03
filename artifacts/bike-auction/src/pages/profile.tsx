import { useLocation } from "wouter";
import { useGetMe, getGetMeQueryKey } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import { clearAuth } from "@/lib/auth";
import { formatDistanceToNow } from "date-fns";

export function Profile() {
  const [, setLocation] = useLocation();
  const { data: user, isLoading } = useGetMe({ query: { retry: false, queryKey: getGetMeQueryKey() } });

  const handleLogout = () => {
    clearAuth();
    setLocation("/login");
  };

  if (isLoading) {
    return (
      <div className="max-w-md mx-auto space-y-6 animate-pulse">
        <Skeleton className="h-12 w-64" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (!user) {
    setLocation("/login");
    return null;
  }

  const roleBadge: Record<string, string> = {
    admin: "bg-primary text-white",
    seller: "bg-zinc-800 text-white",
    buyer: "bg-zinc-200 text-zinc-900",
  };

  return (
    <div className="max-w-md mx-auto space-y-8">
      <div className="border-b-2 border-primary pb-4">
        <h1 className="text-4xl font-black uppercase tracking-tighter">Profile</h1>
      </div>

      <div className="border bg-card p-6 space-y-6">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 bg-primary flex items-center justify-center text-primary-foreground text-3xl font-black uppercase">
            {user.name.charAt(0)}
          </div>
          <div>
            <h2 className="text-2xl font-black uppercase">{user.name}</h2>
            <p className="text-muted-foreground text-sm">{user.email}</p>
          </div>
        </div>

        <Separator />

        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <p className="text-[10px] font-black uppercase text-muted-foreground mb-1">Role</p>
            <span className={`px-3 py-1 text-xs font-black uppercase ${roleBadge[user.role] ?? "bg-zinc-500 text-white"}`}>
              {user.role}
            </span>
          </div>
          <div>
            <p className="text-[10px] font-black uppercase text-muted-foreground mb-1">Member Since</p>
            <p className="font-bold">{formatDistanceToNow(new Date(user.createdAt), { addSuffix: true })}</p>
          </div>
        </div>

        <Separator />

        <div className="space-y-3">
          <Button
            variant="outline"
            className="w-full rounded-none font-bold uppercase"
            onClick={() => setLocation("/dashboard")}
          >
            Go to Dashboard
          </Button>
          <Button
            variant="outline"
            onClick={handleLogout}
            className="w-full rounded-none font-bold uppercase border-destructive text-destructive hover:bg-destructive hover:text-white"
          >
            Logout
          </Button>
        </div>
      </div>
    </div>
  );
}
