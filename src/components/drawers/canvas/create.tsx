import { Plus } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Form } from "@/components/ui/form";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AppearanceTab } from "@/components/drawers/canvas/partials/appearance";
import { DetailsTab } from "@/components/drawers/canvas/partials/details";
import { PresetTab } from "@/components/drawers/canvas/partials/preset";
import { RoleTab } from "@/components/drawers/canvas/partials/role";
import { providerCommand } from "@/lib/agents";
import { configureNodeDefaults, configureNodeSchema } from "@/schemas/canvas";
import { useAgentsStore } from "@/stores/agents";
import type { ConfigureNodeValues } from "@/schemas/canvas";
import type { CanvasNodeData } from "@/types/canvas";
import { X } from "lucide-react";
import { useState } from "react";

type Props = {
  kind?: "terminal" | "agent";
  onCreate: (data: CanvasNodeData) => void;
  onClose: () => void;
};

type Tab = "details" | "preset" | "role" | "appearance";

const TABS: Array<{ id: Tab; label: string }> = [
  { id: "details", label: "Details" },
  { id: "preset", label: "Preset" },
  { id: "role", label: "Role" },
  { id: "appearance", label: "Appearance" },
];

const PANEL_CLASS =
  "mt-0 h-full flex-col gap-5 overflow-y-auto px-5 py-5 data-[state=inactive]:hidden data-[state=active]:flex";

export function CreateTerminalDialog({ kind = "terminal", onCreate, onClose }: Props) {
  const { providers, presets } = useAgentsStore((state) => state);
  const [tab, setTab] = useState<Tab>("details");

  const form = useForm<ConfigureNodeValues>({
    resolver: zodResolver(configureNodeSchema),
    defaultValues: {
      ...configureNodeDefaults({}, providers),
      provider:
        kind === "agent"
          ? (providers.find((candidate) => candidate.installed)?.id ?? providers[0]?.id ?? null)
          : null,
      title: "",
    },
  });

  const provider = useWatch({ control: form.control, name: "provider" });
  const selectedProvider = providers.find((candidate) => candidate.id === provider) ?? null;
  const defaultTitle =
    kind === "agent"
      ? (selectedProvider?.displayName ?? "Agent")
      : (selectedProvider?.displayName ?? "Terminal");

  const chooseProvider = (id: string | null) => {
    form.setValue("provider", id, { shouldDirty: true });
    form.setValue("command", providerCommand(providers, id), { shouldDirty: true });
  };

  const submit = form.handleSubmit((values) => {
    const payload: CanvasNodeData = {
      title: values.title || defaultTitle,
      provider: values.provider,
      command: values.command || providerCommand(providers, values.provider),
      presetId: values.provider ? values.presetId : "",
      roleName: values.provider ? values.roleName.trim() : "",
      roleText: values.provider ? values.roleText.trim() : "",
      icon: values.provider ? undefined : values.icon,
      accent: values.accent,
      theme: values.theme,
      font: values.font,
    };

    onCreate(payload);
    toast.success("Terminal created");
  });

  const title = kind === "agent" ? "New agent" : "New terminal";

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        className="flex max-h-[calc(100vh-2rem)] flex-col gap-0 overflow-hidden rounded-[14px] p-0 sm:max-w-[560px]"
      >
        <Form {...form}>
          <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <div className="flex h-[58px] shrink-0 items-center justify-between px-5">
              <DialogTitle className="text-base font-semibold">{title}</DialogTitle>
              <Button type="button" variant="ghost" size="icon-sm" onClick={onClose}>
                <X />
                <span className="sr-only">Close</span>
              </Button>
            </div>
            <DialogDescription className="sr-only">
              Create the agent, preset, role, and appearance of this terminal.
            </DialogDescription>

            <Tabs
              value={tab}
              onValueChange={(value) => setTab(value as Tab)}
              className="h-[398px] shrink-0 flex flex-col gap-0"
            >
              <TabsList
                variant="line"
                className="h-[46px] w-full shrink-0 justify-start gap-6 rounded-none bg-transparent p-0 px-5 group-data-horizontal/tabs:h-[46px]"
              >
                {TABS.map((item) => (
                  <TabsTrigger
                    key={item.id}
                    value={item.id}
                    className="h-[46px] flex-none rounded-none px-0 text-[13px] font-medium text-muted-foreground after:bg-primary group-data-horizontal/tabs:after:bottom-0"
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

            <div className="flex h-16 shrink-0 items-center justify-end gap-2 bg-input/30 px-5">
              <Button type="button" variant="ghost" className="h-[34px] px-3.5" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" className="h-[34px] px-4">
                <Plus />
                Create terminal
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
