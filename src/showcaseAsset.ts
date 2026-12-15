const assetWindow = window as Window & {
  GOT_MOC_CONFIG?: { showcaseAssetBase?: string };
  gotMocShowcaseAssets?: Record<string, string>;
};

export function showcaseAsset(name: string) {
  if (location.protocol === "file:") {
    return assetWindow.gotMocShowcaseAssets?.[name] ?? "assets/showcase/" + name;
  }

  const base = assetWindow.GOT_MOC_CONFIG?.showcaseAssetBase?.trim().replace(/\/+$/, "");
  return (base || "assets/showcase") + "/" + name;
}
