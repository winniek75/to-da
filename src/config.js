// 接続先。ここにあるキーは公開用（publishable）で、ブラウザに置いてよいものです。
// データの保護はデータベース側の権限ルール（RLS）で行っています。
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://qgzerjxqdklithczbfyi.supabase.co';
export const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_NgPnbveru-cptn8sKv___g_vsyF8Z_7';
