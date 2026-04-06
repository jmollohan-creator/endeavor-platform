import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Home } from "lucide-react";

export default function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center h-full py-24 text-center">
      <div className="text-5xl font-bold font-display text-muted-foreground/30 mb-4">404</div>
      <h2 className="text-base font-semibold mb-2">Page not found</h2>
      <p className="text-sm text-muted-foreground mb-6">The page you're looking for doesn't exist.</p>
      <Link href="/">
        <Button size="sm" className="gap-2">
          <Home size={14} />
          Back to Dashboard
        </Button>
      </Link>
    </div>
  );
}
