import { Link, Outlet, createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/client/components/AppShell";
import { Badge } from "@/client/components/ui/badge";
import { getShell } from "@/serverFunctions/app";

export const Route = createFileRoute("/_member")({
  loader: () => getShell(),
  component: MemberLayout,
});

const LINKS = [
  { to: "/", label: "Dictate" },
  { to: "/history", label: "History" },
  { to: "/reminders", label: "Reminders" },
  { to: "/vocabulary", label: "Vocabulary" },
  { to: "/settings", label: "Settings" },
] as const;

function MemberLayout() {
  const { due } = Route.useLoaderData();
  return (
    <AppShell
      nav={
        <nav className="flex min-w-0 items-center gap-3 overflow-x-auto text-sm">
          {LINKS.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              activeOptions={{ exact: link.to === "/" }}
              className="inline-flex shrink-0 items-center gap-1 text-muted-foreground transition-colors hover:text-foreground"
              activeProps={{ className: "text-foreground font-medium" }}
            >
              {link.label}
              {link.to === "/reminders" && due > 0 ? (
                <Badge variant="destructive" data-testid="nav-due-count">
                  {due}
                </Badge>
              ) : null}
            </Link>
          ))}
        </nav>
      }
    >
      <Outlet />
    </AppShell>
  );
}
