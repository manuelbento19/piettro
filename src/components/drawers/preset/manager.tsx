import { useEffect, useState, type ReactNode } from "react";
import { Check, Plus, Trash2, X } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { cn } from "cn";

import { createAgentPreset, removeAgentPreset, updateAgentPreset } from "@/actions/agents";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { getProviderName, providerConsumesConfig } from "@/lib/agents";
import { agentPresetSchema, type AgentPresetValues } from "@/schemas/agent";
import { useAgentsStore } from "@/stores/agents";
import type { AgentPreset } from "@/types/agent";
import { AgentIcon } from "@/components/agents/agent-icon";
import { CircleAlert } from "lucide-react";

type Props = {
  children: ReactNode;
};

const emptyValues: AgentPresetValues = {
  name: "",
  provider: "",
  model: "",
  agent: "",
};

const toValues = (preset: AgentPreset): AgentPresetValues => ({
  name: preset.name,
  provider: preset.provider,
  model: preset.config.model ?? "",
  agent: preset.config.agent ?? "",
});

export function PresetsManagerDialog({ children }: Props) {
  const [open, setOpen] = useState(false);
  const { state, setState } = useAgentsStore();
  const { providers, presets } = state;

  const defaultProvider =
    providers.find((provider) => provider.installed)?.id ?? providers[0]?.id ?? "";
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedPreset = presets.find((preset) => preset.id === selectedId) ?? null;

  const form = useForm<AgentPresetValues>({
    resolver: zodResolver(agentPresetSchema),
    defaultValues: emptyValues,
  });

  useEffect(() => {
    if (!open) {
      setSelectedId(null);
      form.reset({ ...emptyValues, provider: defaultProvider });
      return;
    }
    if (presets.length === 0) {
      setSelectedId(null);
      form.reset({ ...emptyValues, provider: defaultProvider });
      return;
    }
    if (selectedId && presets.some((preset) => preset.id === selectedId)) {
      const preset = presets.find((candidate) => candidate.id === selectedId)!;
      form.reset(toValues(preset));
      return;
    }
    const first = presets[0];
    setSelectedId(first.id);
    form.reset(toValues(first));
  }, [open, presets, selectedId, defaultProvider, form]);

  const watchProvider = form.watch("provider");
  const warning =
    selectedPreset !== null &&
    watchProvider &&
    selectedPreset.provider !== watchProvider &&
    !providerConsumesConfig(watchProvider);

  const handleNew = () => {
    setSelectedId(null);
    form.reset({ ...emptyValues, provider: defaultProvider });
  };

  const handleSelect = (preset: AgentPreset) => {
    setSelectedId(preset.id);
    form.reset(toValues(preset));
  };

  const onSubmit = (values: AgentPresetValues) => {
    if (selectedPreset) {
      updateAgentPreset(setState, selectedPreset.id, {
        name: values.name.trim(),
        provider: values.provider,
        config: {
          ...(values.model?.trim() ? { model: values.model.trim() } : {}),
          ...(values.agent?.trim() ? { agent: values.agent.trim() } : {}),
        },
      });
      toast.success("Preset updated");
      return;
    }

    createAgentPreset(setState, {
      name: values.name.trim(),
      provider: values.provider,
      config: {
        ...(values.model?.trim() ? { model: values.model.trim() } : {}),
        ...(values.agent?.trim() ? { agent: values.agent.trim() } : {}),
      },
    });
    toast.success("Preset created");
  };

  const onDelete = () => {
    if (!selectedPreset) return;
    removeAgentPreset(setState, selectedPreset.id);
    toast.success("Preset deleted");
    setSelectedId(null);
    form.reset({ ...emptyValues, provider: defaultProvider });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent
        showCloseButton={false}
        className="flex h-[560px] max-h-[calc(100vh-2rem)] w-full max-w-[760px] flex-col gap-0 overflow-hidden rounded-[14px] p-0"
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-border px-5">
          <div>
            <p className="text-base font-semibold">Agent presets</p>
            <p className="text-xs text-muted-foreground">
              Reusable launch settings, available to every agent terminal.
            </p>
          </div>
          <Button type="button" variant="ghost" size="icon-sm" onClick={() => setOpen(false)}>
            <X />
            <span className="sr-only">Close</span>
          </Button>
        </div>

        <div className="flex min-h-0 flex-1">
          <div className="flex w-[300px] shrink-0 flex-col border-r border-border">
            <div className="flex items-center justify-between px-3.5 py-3">
              <p className="text-xs text-muted-foreground">{presets.length} presets</p>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-2"
                onClick={handleNew}
              >
                <Plus />
                New
              </Button>
            </div>
            <div className="flex flex-1 flex-col gap-1 overflow-y-auto px-2 pb-2">
              {presets.length === 0 ? (
                <div className="mt-6 flex flex-col items-center gap-2 px-4 text-center">
                  <p className="text-sm font-medium">No presets yet</p>
                  <p className="text-xs text-muted-foreground">
                    Save a provider, model, and agent once, then reuse it on any terminal.
                  </p>
                  <Button type="button" size="sm" className="mt-2" onClick={handleNew}>
                    <Plus />
                    New preset
                  </Button>
                </div>
              ) : (
                presets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelect(preset)}
                    className={cn(
                      "flex items-center gap-2 rounded-lg px-2.5 py-2 text-left transition-colors",
                      selectedId === preset.id ? "bg-accent" : "hover:bg-accent/50",
                    )}
                  >
                    <AgentIcon
                      provider={preset.provider}
                      className="size-4 text-muted-foreground"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium">{preset.name}</p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {getProviderName(providers, preset.provider)}
                      </p>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          <div className="flex min-h-0 flex-1 flex-col">
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="flex h-full flex-col">
                <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-6 py-6">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem className="gap-2">
                        <FormLabel className="text-xs font-medium text-muted-foreground">
                          Preset name
                        </FormLabel>
                        <FormControl>
                          <Input {...field} />
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="provider"
                    render={({ field }) => (
                      <FormItem className="gap-2">
                        <FormLabel className="text-xs font-medium text-muted-foreground">
                          Provider
                        </FormLabel>
                        <p className="text-[11px] text-muted-foreground">
                          The preset&apos;s model and agent flags apply to this provider only.
                        </p>
                        <FormControl>
                          <div className="flex flex-wrap gap-2">
                            {providers.map((provider) => (
                              <button
                                key={provider.id}
                                type="button"
                                aria-pressed={field.value === provider.id}
                                onClick={() => field.onChange(provider.id)}
                                className={cn(
                                  "h-10 rounded-lg border px-3 text-[13px] transition-colors",
                                  field.value === provider.id
                                    ? "border-primary bg-primary/10 text-primary"
                                    : "border-border bg-input/30 text-muted-foreground hover:text-foreground",
                                )}
                              >
                                {provider.displayName}
                              </button>
                            ))}
                          </div>
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />

                  <div className="grid grid-cols-2 gap-3">
                    <FormField
                      control={form.control}
                      name="model"
                      render={({ field }) => (
                        <FormItem className="gap-2">
                          <FormLabel className="text-xs font-medium text-muted-foreground">
                            Model
                          </FormLabel>
                          <FormControl>
                            <Input {...field} placeholder="e.g. anthropic/claude-haiku-4" />
                          </FormControl>
                          <FormMessage className="text-[11px]" />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="agent"
                      render={({ field }) => (
                        <FormItem className="gap-2">
                          <FormLabel className="text-xs font-medium text-muted-foreground">
                            Agent
                          </FormLabel>
                          <FormControl>
                            <Input {...field} placeholder="e.g. build" />
                          </FormControl>
                          <FormMessage className="text-[11px]" />
                        </FormItem>
                      )}
                    />
                  </div>

                  {warning && selectedPreset && (
                    <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-700 dark:text-amber-400">
                      <CircleAlert className="mt-0.5 size-4 shrink-0" />
                      <div>
                        <p className="font-medium">
                          Only applies to {getProviderName(providers, selectedPreset.provider)}
                        </p>
                        <p className="mt-0.5 text-amber-700/80 dark:text-amber-400/80">
                          Model and agent flags are ignored by the other providers.
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex h-16 shrink-0 items-center justify-between border-t border-border px-6">
                  <Button
                    type="button"
                    variant="ghost"
                    className="text-muted-foreground"
                    onClick={onDelete}
                    disabled={!selectedPreset}
                  >
                    <Trash2 />
                    Delete
                  </Button>
                  <div className="flex items-center gap-2">
                    <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                      Cancel
                    </Button>
                    <Button type="submit">
                      <Check />
                      {selectedPreset ? "Save preset" : "Create preset"}
                    </Button>
                  </div>
                </div>
              </form>
            </Form>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
