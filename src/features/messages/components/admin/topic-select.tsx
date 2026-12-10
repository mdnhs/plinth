import { Icon } from "@/shared/ui/icon/icon";
import { topicOptions } from "../../lib/admin";

export type TopicSelectProps = {
  /** The id of the "Topic" meta key that names the select. */
  labelledBy: string;
  value: string | null;
  topics: readonly string[];
  disabled: boolean;
  onChange: (topic: string | null) => void;
};

const NO_TOPIC = "";

/**
 * The Topic meta value (MSG-052, OD-242; drawn as the plain value "Job" in `95:2429`): a compact native select in the
 * meta value style (Label/Small `foreground`) with a 12px chevron, offering "No topic", the owner's topics and a
 * removed topic the message still has. A change saves at once (the inbox sends it with the version).
 */
export function TopicSelect({ labelledBy, value, topics, disabled, onChange }: TopicSelectProps) {
  return (
    <span data-slot="topic-select" className="relative inline-flex items-center">
      <select
        aria-labelledby={labelledBy}
        value={value ?? NO_TOPIC}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value === NO_TOPIC ? null : event.target.value)}
        className="cursor-pointer appearance-none rounded-xs bg-transparent pr-space-4 text-label-small leading-[18px] text-foreground outline-none focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50"
      >
        <option value={NO_TOPIC}>No topic</option>
        {topicOptions(topics, value).map((topic) => (
          <option key={topic} value={topic}>
            {topic}
          </option>
        ))}
      </select>
      <Icon
        name="arrow-down-01"
        size={12}
        className="pointer-events-none absolute right-0 text-muted-foreground"
      />
    </span>
  );
}
