import { useEffect } from "react";
import { Link } from "react-router-dom";
import { Map } from "lucide-react";
import { Button } from "@/components/ui/button";
import { achieve } from "@/lib/fun";
import { fill } from "@/lib/skin";

export function NotFoundPage() {
  useEffect(() => achieve("off-the-map"), []);
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 px-4 py-24 text-center">
      <Map aria-hidden="true" className="size-10 text-primary" />
      <p className="font-mono text-xs tracking-[0.25em] text-primary uppercase">Floor not found</p>
      <h1 className="text-2xl font-black tracking-wide uppercase">You've wandered off the map</h1>
      <p className="max-w-md text-muted-foreground">This page doesn't exist. Head back to the safe room before something with too many teeth notices you.</p>
      <Button asChild>
        <Link to="/">{fill("Back to the {party}")}</Link>
      </Button>
    </div>
  );
}

export default NotFoundPage;
