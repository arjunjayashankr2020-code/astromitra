/* Local stand-in for the Space SDK's SafeAreaTopScrim: paints the
 * status-bar safe area in the header colour, like the Space shell. */
export function SafeAreaTopScrim({ backgroundColor }: { backgroundColor?: string }) {
  return (
    <div
      aria-hidden
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        height: "env(safe-area-inset-top, 0px)",
        backgroundColor: backgroundColor ?? "transparent",
        zIndex: 40,
        pointerEvents: "none",
      }}
    />
  );
}
