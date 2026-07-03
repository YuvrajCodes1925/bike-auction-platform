import { useListBikes, getListBikesQueryKey } from "@workspace/api-client-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export function Bikes() {
  const { data: bikes, isLoading } = useListBikes({}, { query: { queryKey: getListBikesQueryKey({}) } });

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 border-b-2 border-primary pb-4">
        <div>
          <h1 className="text-4xl font-black uppercase tracking-tighter">Browse Fleet</h1>
          <p className="text-muted-foreground">All registered bikes in the system.</p>
        </div>
      </div>

      {isLoading ? (
        <div className="grid md:grid-cols-3 gap-6">
          {[1,2,3,4,5,6].map(i => (
            <div key={i} className="border p-4 space-y-4">
              <Skeleton className="h-48 w-full" />
              <Skeleton className="h-6 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          ))}
        </div>
      ) : bikes?.length === 0 ? (
        <div className="text-center py-24 border bg-card">
          <h3 className="text-2xl font-bold uppercase text-muted-foreground">No bikes found</h3>
        </div>
      ) : (
        <div className="grid md:grid-cols-3 gap-6">
          {bikes?.map(bike => (
            <div key={bike.id} className="group border bg-card hover:border-primary transition-colors flex flex-col">
              <div className="aspect-video bg-muted relative overflow-hidden">
                {bike.imageUrl ? (
                  <img src={bike.imageUrl} alt={bike.title} className="object-cover w-full h-full group-hover:scale-105 transition-transform" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-muted-foreground font-bold uppercase opacity-20 text-4xl">NO IMG</div>
                )}
                <div className="absolute top-2 right-2 bg-black text-white text-xs font-bold px-2 py-1 uppercase border border-white/20">
                  {bike.status.replace("_", " ")}
                </div>
              </div>
              <div className="p-5 flex-1 flex flex-col">
                <h3 className="font-bold text-xl uppercase leading-tight line-clamp-1 mb-1">{bike.title}</h3>
                <p className="text-sm text-muted-foreground uppercase font-mono mb-4">{bike.brand} {bike.model} • {bike.year}</p>
                <div className="text-xs font-bold uppercase px-2 py-1 bg-zinc-100 dark:bg-zinc-800 w-fit mb-4">
                  Condition: {bike.condition}
                </div>
                
                <Button className="w-full mt-auto rounded-none font-bold uppercase tracking-widest" variant="outline" asChild>
                  <Link href={`/bikes/${bike.id}`}>View Specs</Link>
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
