"use client";

import { useTranslations } from "next-intl";
import { Component, Suspense, useSyncExternalStore, type ReactNode } from "react";

let webgl: boolean | undefined;

function hasWebGl(): boolean {
  if (webgl === undefined) {
    const context = document.createElement("canvas").getContext("webgl2");
    webgl = context !== null;
    context?.getExtension("WEBGL_lose_context")?.loseContext();
  }
  return webgl;
}

const never = () => () => {};

class SceneErrorBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  render = () => (this.state.failed ? this.props.fallback : this.props.children);
}

/**
 * Holds a 3D scene, whose code is only downloaded here. Without WebGL, or when the scene fails, its 2D
 * stand-in takes the same place.
 */
export function SceneFrame({
  label,
  fallback,
  className,
  children,
}: {
  /** Describes the scene to people who cannot see it. */
  label: string;
  fallback: ReactNode;
  className: string;
  /** A React.lazy component. */
  children: ReactNode;
}) {
  const t = useTranslations("scene");
  const supported = useSyncExternalStore<boolean | null>(never, hasWebGl, () => null);
  const loading = <p className="grid h-full place-items-center text-muted">{t("loading")}</p>;
  const flat = (
    <div className="flex h-full flex-col items-center justify-center gap-3 overflow-hidden p-4">
      {fallback}
      <p className="text-sm text-muted">{t("noWebGl")}</p>
    </div>
  );

  return (
    <div className={`relative ${className}`} role="group" aria-label={label}>
      {supported === null ? (
        loading
      ) : supported ? (
        <SceneErrorBoundary fallback={flat}>
          <Suspense fallback={loading}>{children}</Suspense>
        </SceneErrorBoundary>
      ) : (
        flat
      )}
    </div>
  );
}
