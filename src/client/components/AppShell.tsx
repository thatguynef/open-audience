import {
  Link,
  useParams,
  useRouterState,
  type LinkOptions,
} from "@tanstack/react-router";
import {
  ChevronLeft,
  CircleHelp,
  PanelLeft,
  Plus,
  Settings,
} from "lucide-react";
import {
  Fragment,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";
import { cn } from "cn";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  useSidebar,
} from "@/client/components/ui/sidebar";
import { PLATFORM_SPECS, type Platform } from "@/lib/platforms";
import { Avatar } from "./bits";
import { NewProjectDialog } from "./NewProjectDialog";
import { PlatformBadge } from "./PlatformIcon";

interface ShellProject {
  id: string;
  name: string;
  avatarUrl: string | null;
  channels: { id: string; platform: Platform }[];
}

const HELP_URL = "https://everyapp.com";

function NavLink({
  linkProps,
  size,
  children,
}: {
  linkProps: LinkOptions;
  size?: "sm";
  children: ReactNode;
}) {
  const { setOpenMobile } = useSidebar();
  return (
    <SidebarMenuItem>
      <Link {...linkProps} onClick={() => setOpenMobile(false)}>
        {({ isActive }) => (
          <SidebarMenuButton
            render={<span />}
            isActive={isActive}
            size={size}
            className={
              size
                ? "h-7 gap-2 px-2.5 text-[13px] leading-[18px] font-normal"
                : undefined
            }
          >
            {children}
          </SidebarMenuButton>
        )}
      </Link>
    </SidebarMenuItem>
  );
}

/** From the root route's loader (src/serverFunctions/gateway.ts). */
function useGatewayUrl() {
  return useRouterState({
    select: (state) => {
      const root = state.matches[0]?.loaderData;
      return root && "gatewayUrl" in root ? root.gatewayUrl : null;
    },
  });
}

function AppSidebar({
  projects,
  onCreate,
  createButton,
}: {
  projects: ShellProject[];
  onCreate: () => void;
  createButton: RefObject<HTMLButtonElement | null>;
}) {
  const gatewayUrl = useGatewayUrl();
  const { setOpenMobile } = useSidebar();
  const { projectId, profileId } = useParams({ strict: false });
  return (
    <Sidebar variant="inset" collapsible="offcanvas" className="md:!p-0">
      <SidebarHeader className="gap-0 px-2 pt-2 pb-1">
        {gatewayUrl ? (
          <a
            href={gatewayUrl}
            aria-label="Back to Every App"
            className="mb-1 inline-flex h-7 w-fit items-center gap-0.5 rounded-md pr-2 pl-0.5 text-sm text-sidebar-foreground/60 transition-colors hover:text-sidebar-foreground"
          >
            <ChevronLeft aria-hidden className="size-4" />
            <span>Every App</span>
          </a>
        ) : null}
        <Link
          to="/"
          onClick={() => setOpenMobile(false)}
          className="px-2 pt-0.5 pb-3 text-[17px] leading-5 font-bold tracking-[-0.02em]"
        >
          OpenAudience
        </Link>
      </SidebarHeader>
      <SidebarContent>
        <nav aria-label="Projects">
          <SidebarGroup className="py-1">
            <SidebarGroupLabel className="justify-between pr-1">
              Projects
              <button
                ref={createButton}
                type="button"
                aria-label="New project"
                onClick={() => {
                  setOpenMobile(false);
                  onCreate();
                }}
                className="flex size-6 items-center justify-center rounded-md text-sidebar-foreground/60 outline-hidden hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring"
              >
                <Plus aria-hidden className="size-4" />
              </button>
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {projects.map((project) => (
                  <Fragment key={project.id}>
                    <NavLink
                      linkProps={{
                        to: "/projects/$projectId",
                        params: { projectId: project.id },
                      }}
                    >
                      <Avatar
                        src={project.avatarUrl}
                        name={project.name}
                        className="size-5 text-[8px]"
                      />
                      <span>{project.name}</span>
                    </NavLink>
                    {project.channels.length &&
                    (project.id === projectId ||
                      project.channels.some(
                        (channel) => channel.id === profileId,
                      )) ? (
                      <Channels channels={project.channels} />
                    ) : null}
                  </Fragment>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </nav>
      </SidebarContent>
      <SidebarFooter className="gap-0 border-t border-sidebar-border pb-[max(--spacing(2),env(safe-area-inset-bottom))]">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              render={<a href={HELP_URL} target="_blank" rel="noreferrer" />}
            >
              <CircleHelp aria-hidden />
              <span>Help &amp; Community</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <NavLink linkProps={{ to: "/settings" }}>
            <Settings aria-hidden />
            <span>Settings</span>
          </NavLink>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}

/** The current project's own accounts, under it: one row per platform. */
function Channels({ channels }: { channels: ShellProject["channels"] }) {
  return (
    <SidebarMenuItem>
      <SidebarMenu aria-label="Channels" className="py-0.5 pl-4.5">
        {channels.map((channel) => (
          <NavLink
            key={channel.id}
            linkProps={{
              to: "/profiles/$profileId",
              params: { profileId: channel.id },
              search: (prev: { days?: 7 | 30 | 90 }) => ({ days: prev.days }),
            }}
            size="sm"
          >
            <PlatformBadge platform={channel.platform} size={16} />
            <span>{PLATFORM_SPECS[channel.platform].label}</span>
          </NavLink>
        ))}
      </SidebarMenu>
    </SidebarMenuItem>
  );
}

function MobileTopBar() {
  const { toggleSidebar } = useSidebar();
  return (
    <div className="flex shrink-0 items-center gap-1 border-b border-border bg-card px-2 pt-[calc(env(safe-area-inset-top)+--spacing(1.5))] pb-1.5 md:hidden">
      <button
        type="button"
        aria-label="Toggle sidebar"
        onClick={toggleSidebar}
        className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground"
      >
        <PanelLeft aria-hidden className="size-4" />
      </button>
      <Link to="/" className="ml-1 font-semibold text-foreground">
        OpenAudience
      </Link>
    </div>
  );
}

/**
 * The frame every page sits in: a sidebar (the way back to the
 * Gateway, the projects, Help and Settings) beside one raised panel that
 * scrolls. On a phone the sidebar opens as a sheet from the top bar.
 */
export function AppShell({
  projects,
  children,
}: {
  projects: ShellProject[];
  children: ReactNode;
}) {
  const [creating, setCreating] = useState(false);
  const createButton = useRef<HTMLButtonElement>(null);
  return (
    <SidebarProvider className="h-[100dvh] min-h-0 overflow-hidden">
      <AppSidebar
        projects={projects}
        onCreate={() => setCreating(true)}
        createButton={createButton}
      />
      <SidebarInset className="min-h-0 overflow-hidden bg-panel md:peer-data-[variant=inset]:shadow-[0_1px_2px_rgb(0_0_0/0.06)] dark:md:peer-data-[variant=inset]:border dark:md:peer-data-[variant=inset]:border-border">
        <MobileTopBar />
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      </SidebarInset>
      <NewProjectDialog
        open={creating}
        onOpenChange={setCreating}
        finalFocus={createButton}
      />
    </SidebarProvider>
  );
}

/** A page's column inside the panel. */
export function PageMain({
  narrow = false,
  style,
  children,
}: {
  narrow?: boolean;
  style?: CSSProperties;
  children: ReactNode;
}) {
  return (
    <div
      style={style}
      className={cn(
        "flex min-h-full w-full flex-col px-4 pt-6 pb-10",
        narrow
          ? "max-w-[50rem] space-y-4 lg:px-10 lg:pt-8 lg:pb-16"
          : "mx-auto max-w-[78rem] space-y-5 lg:px-8 lg:pt-7",
      )}
    >
      {children}
    </div>
  );
}
