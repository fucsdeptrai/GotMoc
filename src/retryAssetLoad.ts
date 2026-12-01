import type { Loader } from "three";

const retryingLoaders = new WeakSet<object>();

export function retryAssetLoad<T>(loader: Loader<T>) {
  if (retryingLoaders.has(loader)) return;
  retryingLoaders.add(loader);
  const load = loader.load.bind(loader);

  loader.load = (url, onLoad, onProgress, onError) => load(url, onLoad, onProgress, error => {
    const status = (error as { response?: Response } | undefined)?.response?.status;
    if (error instanceof TypeError || status === 408 || status === 429 || (status !== undefined && status >= 500)) {
      setTimeout(() => load(url, onLoad, onProgress, onError), 750);
    } else {
      onError?.(error);
    }
  });
}
