import { DitherScene } from "@/components/scene/dither-scene";

/** A settings page's title band, with a strip of the landing's living field
 *  fading in from the right so settings share the board's world. */
export function SettingsHeader({
  title,
  lead,
}: {
  title: string;
  lead: string;
}) {
  return (
    <header className="settings-head relative overflow-hidden border-b px-4 py-10 sm:px-8">
      <DitherScene
        className="settings-head__field"
        scenes={["topo", "signal"]}
        cell={3}
        fps={8}
        mask="none"
      />
      <div className="relative">
        <h1 className="display text-4xl">{title}</h1>
        <p className="text-muted-foreground mt-2 max-w-[52ch]">{lead}</p>
      </div>
    </header>
  );
}
