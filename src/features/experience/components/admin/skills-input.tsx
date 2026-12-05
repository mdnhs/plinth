// client: chip input with keyboard add/remove and suggestions (EXP-036, OD-97)
"use client";

import { useId, useState } from "react";
import { Chip } from "@/shared/ui/chip";
import { Icon } from "@/shared/ui/icon/icon";
import { skillSuggestions } from "../../lib/admin";
import { EXPERIENCE_LIMITS } from "../../schemas/experience";

/**
 * Skills & tools `100:5268`: label row with `N / 10`, the chip box (1px `input`, radius md, padding 8, gap 6;
 * focus ring on the box), up to 3 suggestions (pills: 1px `border`, radius full, padding 4/8, 12px plus-sign) and
 * the keyboard hint. Enter adds, Backspace on an empty input removes the last chip, × removes one.
 */
export function SkillsInput({
  skills,
  onChange,
  pool,
  error,
}: {
  skills: string[];
  onChange: (skills: string[]) => void;
  pool: readonly string[];
  error?: string;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  const [text, setText] = useState("");
  const full = skills.length >= EXPERIENCE_LIMITS.skills;

  const add = (raw: string) => {
    const skill = raw.trim().slice(0, EXPERIENCE_LIMITS.skill);
    if (!skill || full) return;
    if (skills.some((s) => s.toLowerCase() === skill.toLowerCase())) return;
    onChange([...skills, skill]);
    setText("");
  };
  const suggestions = skillSuggestions(pool, skills, text);

  return (
    <div data-slot="experience-skills" className="flex flex-col gap-space-1-5">
      <div className="flex items-start">
        <label
          htmlFor={id}
          className="min-w-px flex-1 text-label-small leading-[18px] text-foreground"
        >
          Skills &amp; tools
        </label>
        <span className="text-caption leading-4 whitespace-nowrap text-muted-foreground">
          {skills.length} / {EXPERIENCE_LIMITS.skills}
        </span>
      </div>
      <div
        data-slot="experience-skills-box"
        data-invalid={error ? true : undefined}
        className="flex flex-wrap content-center items-center gap-space-1-5 rounded-md border border-input bg-background p-space-2 has-[input:focus-visible]:ring-focus data-[invalid]:border-destructive"
      >
        {skills.map((skill) => (
          <Chip key={skill} onRemove={() => onChange(skills.filter((s) => s !== skill))}>
            {skill}
          </Chip>
        ))}
        <input
          id={id}
          value={text}
          disabled={full}
          aria-describedby={hintId}
          aria-invalid={error ? true : undefined}
          placeholder={skills.length === 0 ? "Add a skill…" : undefined}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add(text);
            } else if (e.key === "Backspace" && text === "" && skills.length > 0) {
              e.preventDefault();
              onChange(skills.slice(0, -1));
            }
          }}
          className="h-[22px] min-w-[80px] flex-1 bg-transparent text-body-small text-foreground outline-none placeholder:text-muted-foreground"
        />
      </div>
      <div
        id={hintId}
        data-testid="experience-skill-suggestions"
        className="flex flex-wrap items-center gap-space-1-5 text-caption leading-4 text-muted-foreground"
      >
        {suggestions.length > 0 && !full ? (
          <>
            <span>Suggestions:</span>
            {suggestions.map((skill) => (
              <button
                key={skill}
                type="button"
                aria-label={`Add ${skill}`}
                onClick={() => add(skill)}
                className="inline-flex cursor-pointer items-center gap-space-1 rounded-full border border-border px-space-2 py-space-1 text-label-xsmall leading-4 text-foreground outline-none hover:bg-accent focus-visible:ring-focus"
              >
                <Icon name="plus-sign" size={12} />
                {skill}
              </button>
            ))}
          </>
        ) : null}
        <span>· Press Enter to add, Backspace to remove</span>
      </div>
      {error ? <p className="text-caption text-destructive">{error}</p> : null}
    </div>
  );
}
