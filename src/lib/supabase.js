const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isCloudSharingConfigured = Boolean(url && anonKey);

let clientPromise = null;
/** Dynamically imports @supabase/supabase-js ONLY when cloud sharing is configured & used. */
function getSupabase() {
  if (!isCloudSharingConfigured) return Promise.resolve(null);
  if (!clientPromise) {
    clientPromise = import("@supabase/supabase-js").then(({ createClient }) =>
      createClient(url, anonKey),
    );
  }
  return clientPromise;
}

export async function uploadBoothPhoto(dataUrl, filterId) {
  const supabase = await getSupabase();
  if (!supabase) return null;
  const blob = await (await fetch(dataUrl)).blob();
  const fileName = `public/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.jpg`;

  const { error: uploadError } = await supabase.storage
    .from("qc-photos")
    .upload(fileName, blob, {
      contentType: "image/jpeg",
      cacheControl: "2592000",
      upsert: false,
    });
  if (uploadError) throw uploadError;

  const { data: row, error: dbError } = await supabase
    .from("photo_shares")
    .insert({ storage_path: fileName, filter_name: filterId })
    .select("id")
    .single();
  if (dbError) throw dbError;

  return `${window.location.origin}/photo/${row.id}`;
}

export async function fetchSharedPhoto(id) {
  const supabase = await getSupabase();
  if (!supabase || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await supabase
    .from("photo_shares")
    .select("id, storage_path, created_at")
    .eq("id", id)
    .single();
  if (error || !data) return null;
  const { data: pub } = supabase.storage.from("qc-photos").getPublicUrl(data.storage_path);
  return { ...data, imageUrl: pub.publicUrl };
}
