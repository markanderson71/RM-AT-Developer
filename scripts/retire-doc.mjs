// Supersede every live chunk of one reference file by the first chunk of its replacement (§5.6).
//   node scripts/retire-doc.mjs skiing-idp-2025.md national-alpine-activities-2026.md [--dry]
// Why (10/19): the PSIA-RM IDP was replaced by the national activities list; retrieval must see one standard, not two.
// Run AFTER `node scripts/bootstrap.mjs --only psia` has ingested the replacement. Superseded chunks are kept, never deleted.
import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';
const [oldFile, newFile, ...flags] = process.argv.slice(2);
const DRY = flags.includes('--dry');
if (!oldFile || !newFile) { console.error('usage: node scripts/retire-doc.mjs <old.md> <new.md> [--dry]'); process.exit(1); }
const c = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
const { data: repl } = await c.from('chunks').select('id, source_ref').eq('source', 'psia_doc').like('source_ref', `${newFile}#%`).is('superseded_by', null).order('created_at').limit(1);
if (!repl?.length) { console.error(`${newFile}: no live chunks — ingest it first (node scripts/bootstrap.mjs --only psia)`); process.exit(1); }
const { data: old } = await c.from('chunks').select('id, source_ref').eq('source', 'psia_doc').like('source_ref', `${oldFile}#%`).is('superseded_by', null);
console.log(`${oldFile}: ${old?.length || 0} live chunk(s) → superseded by ${repl[0].id.slice(0, 8)} (${repl[0].source_ref})${DRY ? ' (dry run)' : ''}`);
if (!old?.length || DRY) process.exit(0);
const { error } = await c.from('chunks').update({ superseded_by: repl[0].id }).in('id', old.map((x) => x.id));
if (error) { console.error(error); process.exit(1); }
console.log('done. Retrieval now sees the national list only; the IDP chunks remain for history.');
