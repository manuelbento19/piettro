import { useState, type ReactNode } from "react";
import { useWatch, type UseFormReturn } from "react-hook-form";
import { cn } from "cn";

import { NodeGlyph } from "@/components/canvas/partials/node-glyph";
import { AppearanceTab } from "@/components/drawers/canvas/partials/appearance";
import { DetailsTab } from "@/components/drawers/canvas/partials/details";
import { PresetTab } from "@/components/drawers/canvas/partials/preset";
import { ConfigPreview } from "@/components/drawers/canvas/partials/preview";
import { RoleTab } from "@/components/drawers/canvas/partials/role";
import {
  DRAWER_DIALOG_CONTENT,
  DrawerDialogFooter,
  DrawerDialogHeader,
} from "@/components/drawers/shell";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Form } from "@/components/ui/form";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PROVIDER_ICON_COLORS } from "@/constants/agents";
import { WORKSPACE_COLOR_HEX } from "@/constants/workspace";
import { composeRoleInstructions, resolvePromptEntries } from "@/lib/agents";
import { MAX_INSTRUCTION_BYTES, utf8ByteLength } from "@/lib/text";
import type { ConfigureNodeValues } from "@/schemas/canvas";
import { useAgentsStore } from "@/stores/agents";
import type { CanvasNodeData } from "@/types/canvas";

type Props = {
  form: UseFormReturn<ConfigureNodeValues>;
  kind?: "terminal" | "agent";
  title: string;
  description: string;
  fallbackTitle: string;
  actionLabel: string;
  actionIcon: ReactNode;
  onClose: () => void;
  onSubmit: (data: CanvasNodeData) => void;
};

type Tab = "details" | "preset" | "role" | "appearance";

const TABS: Array<{ id: Tab; label: string }> = [
  { id: "details", label: "Details" },
  { id: "preset", label: "Preset" },
  { id: "role", label: "Role" },
  { id: "appearance", label: "Appearance" },
];

const PANEL_CLASS =
  "mt-0 min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 py-5 data-[state=inactive]:hidden data-[state=active]:flex";

export function ConfigDialog({
  form,
  kind = "terminal",
  title,
  description,
  fallbackTitle,
  actionLabel,
  actionIcon,
  onClose,
  onSubmit,
}: Props) {
  const { state } = useAgentsStore();
  const { providers, presets, prompts } = state;
  const [tab, setTab] = useState<Tab>("details");

  const provider = useWatch({ control: form.control, name: "provider" });
  const nodeIcon = useWatch({ control: form.control, name: "icon" });
  const accent = useWatch({ control: form.control, name: "accent" });
  const selectedProvider = providers.find((candidate) => candidate.id === provider) ?? null;
  const defaultTitle = selectedProvider?.displayName ?? fallbackTitle;
  const accentHex = WORKSPACE_COLOR_HEX[accent];
  const isAgent = provider !== null;

  const headerIcon = (
    <NodeGlyph provider={provider} kind={kind} icon={nodeIcon} className="size-5" />
  );
  const headerColor = provider ? PROVIDER_ICON_COLORS[provider] : accentHex;

  const chooseProvider = (id: string | null) => {
    form.setValue("provider", id, { shouldDirty: true });
  };

  const submit = form.handleSubmit((values) => {
    form.clearErrors("roleText");
    if (values.provider) {
      const selected = resolvePromptEntries(values.promptIds, prompts);
      const combined = composeRoleInstructions(values.roleText, selected);
      if (utf8ByteLength(combined) > MAX_INSTRUCTION_BYTES) {
        form.setError("roleText", {
          message: `Role and attached prompts exceed the ${MAX_INSTRUCTION_BYTES}-byte limit.`,
        });
        setTab("role");
        return;
      }
    }

    onSubmit({
      title: values.title || defaultTitle,
      provider: values.provider,
      presetId: values.provider ? values.presetId : "",
      roleName: values.provider ? values.roleName.trim() : "",
      roleText: values.provider ? values.roleText.trim() : "",
      promptIds: values.provider ? values.promptIds : [],
      icon: values.provider ? undefined : values.icon,
      accent: values.accent,
      theme: values.theme,
      font: values.font,
    });
  });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        className={cn(DRAWER_DIALOG_CONTENT, "sm:max-w-[760px]")}
      >
        <Form {...form}>
          <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <DrawerDialogHeader
              eyebrow={isAgent ? "Agents" : "Terminals"}
              title={title}
              description={description}
              icon={headerIcon}
              iconColor={headerColor}
            />

            <div className="grid h-[440px] min-h-0 overflow-hidden sm:grid-cols-[minmax(0,1fr)_248px]">
              <Tabs
                value={tab}
                onValueChange={(value) => setTab(value as Tab)}
                className="flex min-h-0 min-w-0 flex-col gap-0"
              >
                <TabsList
                  variant="line"
                  className="h-11 w-full shrink-0 justify-start gap-6 rounded-none border-b border-border/70 bg-transparent px-5 group-data-horizontal/tabs:h-11"
                >
                  {TABS.map((item) => (
                    <TabsTrigger
                      key={item.id}
                      value={item.id}
                      className="h-11 flex-none rounded-none px-0 text-[13px] font-medium text-muted-foreground after:bg-primary group-data-horizontal/tabs:after:bottom-0"
                    >
                      {item.label}
                    </TabsTrigger>
                  ))}
                </TabsList>

                <TabsContent forceMount value="details" className={PANEL_CLASS}>
                  <DetailsTab
                    control={form.control}
                    providers={providers}
                    onChooseProvider={chooseProvider}
                  />
                </TabsContent>
                <TabsContent forceMount value="preset" className={PANEL_CLASS}>
                  <PresetTab control={form.control} providers={providers} presets={presets} />
                </TabsContent>
                <TabsContent forceMount value="role" className={PANEL_CLASS}>
                  <RoleTab control={form.control} setValue={form.setValue} />
                </TabsContent>
                <TabsContent forceMount value="appearance" className={PANEL_CLASS}>
                  <AppearanceTab control={form.control} providers={providers} />
                </TabsContent>
              </Tabs>

              <ConfigPreview
                control={form.control}
                providers={providers}
                presets={presets}
                prompts={prompts}
                kind={kind}
                fallbackTitle={fallbackTitle}
              />
            </div>

            <DrawerDialogFooter>
              <div className="flex-1" />
              <Button
                type="button"
                variant="ghost"
                className="h-8 px-3.5 text-muted-foreground"
                onClick={onClose}
              >
                Cancel
              </Button>
              <Button type="submit" className="h-8 px-4">
                {actionIcon}
                {actionLabel}
              </Button>
            </DrawerDialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
