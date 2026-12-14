import { useViewport, useViewportStore, ViewportPortal } from "@xyflow/react";

export function MaximizeBackdrop() {
  const { x, y, zoom } = useViewport();
  const width = useViewportStore((state) => state.width);
  const height = useViewportStore((state) => state.height);
  const scale = zoom || 1;

  return (
    <ViewportPortal>
      <div
        className="pointer-events-none"
        style={{
          position: "absolute",
          left: -x / scale,
          top: -y / scale,
          width: width / scale,
          height: height / scale,
          zIndex: 40,
          backgroundColor: "rgb(0 0 0 / 0.45)",
          backdropFilter: "blur(10px)",
          WebkitBackdropFilter: "blur(10px)",
        }}
      />
    </ViewportPortal>
  );
}
