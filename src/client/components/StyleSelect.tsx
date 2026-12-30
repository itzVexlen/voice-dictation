import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/client/components/ui/select";
import { STYLE_LABELS, type StyleId } from "@/client/lib/api";

export function StyleSelect({
  value,
  onChange,
  testId,
  id,
  className,
}: {
  value: StyleId;
  onChange: (style: StyleId) => void;
  testId: string;
  id?: string;
  className?: string;
}) {
  return (
    <Select
      items={STYLE_LABELS}
      value={value}
      onValueChange={(next) => next && onChange(next as StyleId)}
    >
      <SelectTrigger id={id} data-testid={testId} className={className ?? "w-36"}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {Object.entries(STYLE_LABELS).map(([key, label]) => (
          <SelectItem key={key} value={key}>
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
