export const cloudUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
export const cloudKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
export const cloudConfigured = Boolean(cloudUrl && cloudKey);
