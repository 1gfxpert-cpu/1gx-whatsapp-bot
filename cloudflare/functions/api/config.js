import { json } from './_utils.js';

// Configuración NO secreta para que el panel web sepa dónde está Supabase.
export async function onRequestGet({ env }) {
  return json({
    supabaseUrl: env.SUPABASE_URL || '',
    publishableKey: env.SUPABASE_PUBLISHABLE_KEY || '',
    storageBucket: 'product-images',
  });
}
