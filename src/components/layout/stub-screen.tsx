import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

export function StubScreen({
  title,
  blurb,
}: {
  title: string;
  blurb: string;
}) {
  return (
    <div className="animate-rise space-y-4">
      <Badge tone="accent">Coming soon</Badge>
      <h1 className="font-display text-3xl font-extrabold tracking-tight">
        {title}
      </h1>
      <p className="max-w-md text-base leading-relaxed text-fg-muted">{blurb}</p>
      <Card className="text-sm text-fg-muted">
        Stub route — navigation works; content ships in a later pass.
      </Card>
    </div>
  );
}
