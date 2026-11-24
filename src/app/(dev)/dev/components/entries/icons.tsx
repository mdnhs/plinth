// Every Icon wrapper name plus colour and size probes (DSN-008; e2e/design-system/icon.spec.ts).
import { Icon } from "@/shared/ui/icon/icon";
import { iconNames } from "@/shared/ui/icon/icons";

export function IconsEntry() {
  return (
    <div>
      <ul className="flex flex-wrap gap-space-4">
        {iconNames.map((name) => (
          <li key={name} data-icon={name}>
            <Icon name={name} />
          </li>
        ))}
      </ul>
      <p data-probe="icon-color" className="text-brand">
        <Icon name="mail-01" className="inline" />
      </p>
      <p data-probe="icon-16">
        <Icon name="mail-01" size={16} />
      </p>
      <p data-probe="icon-20">
        <Icon name="mail-01" size={20} />
      </p>
    </div>
  );
}
