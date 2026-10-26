import { Sparkles } from "lucide-react";
import type { Control, UseFormSetValue } from "react-hook-form";
import { useWatch } from "react-hook-form";
import { toast } from "sonner";

import { AGENT_ROLE_PRESETS } from "@/constants/agents";
import { Button } from "@/components/ui/button";
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";
import type { ConfigureNodeValues } from "@/schemas/canvas";
import { cn } from "cn";

export function RoleTab({
  control,
  setValue,
}: {
  control: Control<ConfigureNodeValues>;
  setValue: UseFormSetValue<ConfigureNodeValues>;
}) {
  const provider = useWatch({ control, name: "provider" }) ?? null;
  const isAgent = provider !== null;

  const chooseRole = (role: (typeof AGENT_ROLE_PRESETS)[number]) => {
    setValue("roleName", role.name, { shouldDirty: true });
    setValue("roleText", role.instructions, { shouldDirty: true });
  };

  if (!isAgent) {
    return (
      <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
        Roles apply to agent sessions. Pick an agent on the Details tab to inject a role.
      </div>
    );
  }

  return (
    <>
      <FormField
        control={control}
        name="roleName"
        render={({ field }) => (
          <FormItem className="gap-2">
            <FormLabel className="text-xs font-medium text-muted-foreground">Role</FormLabel>
            <FormControl>
              <div className="flex flex-wrap gap-2">
                <RoleChip
                  selected={field.value === ""}
                  onClick={() => {
                    field.onChange("");
                    setValue("roleText", "", { shouldDirty: true });
                  }}
                >
                  None (default)
                </RoleChip>
                {AGENT_ROLE_PRESETS.map((role) => (
                  <RoleChip
                    key={role.name}
                    selected={field.value === role.name}
                    onClick={() => chooseRole(role)}
                  >
                    {role.name}
                  </RoleChip>
                ))}
              </div>
            </FormControl>
            <FormMessage className="text-[11px]" />
          </FormItem>
        )}
      />

      <FormField
        control={control}
        name="roleText"
        render={({ field }) => (
          <FormItem className="gap-2">
            <FormLabel className="text-xs font-medium text-muted-foreground">
              Responsibility
            </FormLabel>
            <FormControl>
              <Textarea
                {...field}
                onChange={(event) => {
                  field.onChange(event);
                  setValue("roleName", "", { shouldDirty: true });
                }}
                placeholder="Review pull requests only — never edit production code. Flag correctness, security and edge-case risks, and cite file paths."
                className="h-[100px] resize-none"
              />
            </FormControl>
            <FormDescription className="text-[11px]">
              Injected when the agent starts · travels with the workspace as role.json
            </FormDescription>
            <FormMessage className="text-[11px]" />
          </FormItem>
        )}
      />

      <div className="flex justify-center">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-[34px] text-muted-foreground"
          onClick={() => toast.info("Role discovery arrives with workspace roles.")}
        >
          <Sparkles />
          Discover roles in workspace
        </Button>
      </div>
    </>
  );
}

function RoleChip({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "h-[30px] rounded-lg px-3 text-[12px] font-medium transition-colors",
        selected
          ? "bg-primary/10 text-primary"
          : "bg-input/30 text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}
