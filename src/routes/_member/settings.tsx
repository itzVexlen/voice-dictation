import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { PageHeader } from "@/client/components/PageHeader";
import { panel } from "@/client/components/Section";
import { StyleSelect } from "@/client/components/StyleSelect";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Label } from "@/client/components/ui/label";
import { Switch } from "@/client/components/ui/switch";
import { errorText, type StyleId } from "@/client/lib/api";
import { getSettings, saveSettings } from "@/serverFunctions/app";

export const Route = createFileRoute("/_member/settings")({
  loader: () => getSettings(),
  head: () => ({ meta: [{ title: "Settings · Voice Dictation" }] }),
  component: Settings,
});

function Settings() {
  const settings = Route.useLoaderData();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  async function save(change: { defaultStyle?: StyleId; privateMode?: boolean }) {
    setError(null);
    try {
      await saveSettings({ data: change });
      await router.invalidate();
    } catch (cause) {
      setError(errorText(cause));
    }
  }

  return (
    <>
      <PageHeader title="Settings" />
      <div className={`${panel} divide-y divide-border`}>
        <div className="flex items-center justify-between gap-4 px-5 py-4">
          <Label htmlFor="default-style">Default style</Label>
          <StyleSelect
            id="default-style"
            testId="default-style"
            value={settings.defaultStyle}
            onChange={(defaultStyle) => void save({ defaultStyle })}
          />
        </div>
        <div className="flex items-center justify-between gap-4 px-5 py-4">
          <div className="space-y-1">
            <Label htmlFor="private-mode">Private mode</Label>
            <p className="text-sm text-muted-foreground">
              Dictations are polished but not saved to your history.
            </p>
          </div>
          <Switch
            id="private-mode"
            data-testid="private-mode"
            checked={settings.privateMode}
            onCheckedChange={(privateMode) => void save({ privateMode })}
          />
        </div>
      </div>
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
    </>
  );
}
