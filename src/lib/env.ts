// Runtime settings. On Cloudflare they are Worker bindings, handed over with every request;
// in local tools they come from process.env.
let bindings: Record<string, any> = {};

export const setEnv = (env?: Record<string, any>) => {
  if (env) bindings = env;
};

export const getEnv = (key: string): string | undefined =>
  bindings[key] ?? (typeof process !== 'undefined' ? process.env?.[key] : undefined);
