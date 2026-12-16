import { useState, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { AtSign, ChevronDown, Coffee, ExternalLink, LifeBuoy, Mail, Star } from "lucide-react";
import { cn } from "cn";

import { PiettroIcon } from "@/components/brand/piettro-icon";
import { GithubIcon, InstagramIcon, LinkedinIcon, XIcon } from "@/components/settings/social-icons";
import { UpdateCard } from "@/components/settings/update-card";

type IconComponent = LucideIcon | ((props: { className?: string }) => ReactNode);

const LINKS = {
  repository: "https://github.com/manuelbento19/piettro",
  issues: "https://github.com/manuelbento19/piettro/issues",
  support: "https://buymeacoffee.com/manuelbento19",
  email: "mailto:manuelbentomb.223@hotmail.com",
  github: "https://github.com/manuelbento19",
  x: "https://x.com/manuelbentomb",
  linkedin: "https://www.linkedin.com/in/manuel-bento/",
  instagram: "https://www.instagram.com/manuelbento.mb/",
} as const;

function LinkCard({
  href,
  icon: Icon,
  title,
  description,
}: {
  href: string;
  icon: IconComponent;
  title: string;
  description: string;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex min-w-0 items-start gap-3 rounded-xl border border-border/70 bg-muted/20 p-4 transition-colors hover:border-border hover:bg-muted/50 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-background/60 text-muted-foreground transition-colors group-hover:text-foreground">
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-sm font-medium">
          {title}
          <ExternalLink className="size-3 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
        </span>
        <span className="mt-0.5 block truncate text-[12px] leading-relaxed text-muted-foreground">
          {description}
        </span>
      </span>
    </a>
  );
}

export function AboutSettings() {
  const [connectOpen, setConnectOpen] = useState(false);

  return (
    <div className="grid gap-6">
      <section className="grid gap-3">
        <div className="grid gap-1">
          <h3 className="text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
            Support
          </h3>
          <p className="text-[12px] leading-relaxed text-muted-foreground">
            Piettro is free and open source. If it helps your workflow, consider supporting its
            development.
          </p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <LinkCard
            href={LINKS.support}
            icon={Coffee}
            title="Buy me a coffee"
            description="Support development with a tip"
          />
          <LinkCard
            href={LINKS.repository}
            icon={Star}
            title="Star on GitHub"
            description="Help others discover Piettro"
          />
          <LinkCard
            href={LINKS.issues}
            icon={LifeBuoy}
            title="Report an issue"
            description="Bugs and feature requests"
          />
          <LinkCard
            href={LINKS.github}
            icon={GithubIcon}
            title="GitHub"
            description="Follow @manuelbento19"
          />
        </div>
      </section>

      <section className="grid gap-3">
        <h3 className="text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
          About
        </h3>
        <div className="flex items-start gap-3.5 rounded-xl border border-border/70 bg-muted/20 p-4">
          <PiettroIcon className="size-10 rounded-xl" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium">Piettro</span>
              <span className="rounded-md border border-border/70 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                v{__APP_VERSION__}
              </span>
            </div>
            <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
              A local-first desktop canvas for terminals, coding agents, and notes.
            </p>
          </div>
        </div>
        <UpdateCard />
      </section>

      <section>
        <button
          type="button"
          aria-expanded={connectOpen}
          aria-controls="contact-social-links"
          onClick={() => setConnectOpen((open) => !open)}
          className="flex w-full items-center justify-between gap-4 rounded-xl border border-border/70 bg-muted/20 px-4 py-3 transition-colors hover:bg-muted/50 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <span className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
            <AtSign className="size-3.5" />
            Contact &amp; social
          </span>
          <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            {connectOpen ? "Hide" : "4 links"}
            <ChevronDown
              className={cn("size-4 transition-transform", connectOpen && "rotate-180")}
            />
          </span>
        </button>

        {connectOpen && (
          <div id="contact-social-links" className="mt-2 grid gap-2 sm:grid-cols-2">
            <LinkCard
              href={LINKS.email}
              icon={Mail}
              title="Email"
              description="manuelbentomb.223@hotmail.com"
            />

            <LinkCard href={LINKS.x} icon={XIcon} title="X" description="Follow @manuelbentomb" />
            <LinkCard
              href={LINKS.linkedin}
              icon={LinkedinIcon}
              title="LinkedIn"
              description="Connect with Manuel Bento"
            />
            <LinkCard
              href={LINKS.instagram}
              icon={InstagramIcon}
              title="Instagram"
              description="Follow @manuelbento.mb"
            />
          </div>
        )}
      </section>
    </div>
  );
}
