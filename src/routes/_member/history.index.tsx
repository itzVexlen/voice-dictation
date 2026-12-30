import { Link, createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { PageHeader } from "@/client/components/PageHeader";
import { panel } from "@/client/components/Section";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/client/components/ui/alert-dialog";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/client/components/ui/empty";
import { Input } from "@/client/components/ui/input";
import { STYLE_LABELS, formatWhen, type StyleId } from "@/client/lib/api";
import { deleteAllDictations, getHistory } from "@/serverFunctions/app";

export const Route = createFileRoute("/_member/history/")({
  validateSearch: (search: Record<string, unknown>): { q?: string } =>
    typeof search.q === "string" && search.q ? { q: search.q } : {},
  loaderDeps: ({ search }) => ({ q: search.q ?? "" }),
  loader: ({ deps }) => getHistory({ data: { q: deps.q } }),
  head: () => ({ meta: [{ title: "History · Voice Dictation" }] }),
  component: History,
});

function History() {
  const { dictations, totalWords } = Route.useLoaderData();
  const q = Route.useSearch().q ?? "";
  const navigate = useNavigate({ from: "/history/" });
  const router = useRouter();
  const [query, setQuery] = useState(q);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (query === q) return;
    const timer = setTimeout(
      () => void navigate({ search: query ? { q: query } : {}, replace: true }),
      250,
    );
    return () => clearTimeout(timer);
  }, [query, q, navigate]);

  async function clearAll() {
    await deleteAllDictations();
    setConfirming(false);
    await router.invalidate();
  }

  return (
    <>
      <PageHeader
        title="History"
        description={
          <span data-testid="total-words">
            {totalWords.toLocaleString()} {totalWords === 1 ? "word" : "words"} dictated
          </span>
        }
        actions={
          dictations.length > 0 || q ? (
            <AlertDialog open={confirming} onOpenChange={setConfirming}>
              <AlertDialogTrigger
                render={<Button variant="outline" size="sm" data-testid="delete-all" />}
              >
                Delete all
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete all dictations?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Every saved dictation is removed for good.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    variant="destructive"
                    data-testid="confirm-delete-all"
                    onClick={() => void clearAll()}
                  >
                    Delete all
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          ) : null
        }
      />

      <Input
        type="search"
        placeholder="Search"
        aria-label="Search dictations"
        data-testid="history-search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />

      {dictations.length === 0 ? (
        <Empty className={panel}>
          <EmptyHeader>
            <EmptyTitle>{q ? "Nothing matches" : "No dictations yet"}</EmptyTitle>
            {q ? null : (
              <EmptyDescription>
                Record or type something on Dictate and it will appear here.
              </EmptyDescription>
            )}
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className={`${panel} divide-y divide-border`}>
          {dictations.map((d) => (
            <li key={d.id}>
              <Link
                to="/history/$id"
                params={{ id: d.id }}
                data-testid="history-item"
                className="block space-y-1 px-5 py-4 transition-colors hover:bg-muted/50"
              >
                <p className="line-clamp-2 text-sm">{d.text}</p>
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span>{formatWhen(d.createdAt)}</span>
                  <Badge variant="outline">{STYLE_LABELS[d.style as StyleId] ?? d.style}</Badge>
                  {d.language ? <span className="capitalize">{d.language}</span> : null}
                  <span>
                    {d.wordCount} {d.wordCount === 1 ? "word" : "words"}
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
