import Link from "next/link";
import { desc, count } from "drizzle-orm";
import { requireAdminPage } from "@/lib/auth/admin";
import { getDb, schema } from "@/db/client";
import { PageHeader } from "@/components/admin/shell";
import { formatDateTime } from "@/lib/time";

export const metadata = { title: "Audit log" };
const PAGE = 50;

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await requireAdminPage("OWNER");
  const page = Math.max(1, Number((await searchParams).page ?? 1) || 1);
  const db = await getDb();
  const [rows, [{ n }]] = await Promise.all([
    db.select().from(schema.auditLogs).orderBy(desc(schema.auditLogs.createdAt)).limit(PAGE).offset((page - 1) * PAGE),
    db.select({ n: count() }).from(schema.auditLogs),
  ]);
  return (
    <>
      <PageHeader title="Activity log" sub="Every change made by the owner and staff." back={{ href: "/admin/settings/advanced", label: "Advanced" }} />
      <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-line bg-surface-low text-xs text-muted">
            <tr>
              <th scope="col" className="px-4 py-3">When</th>
              <th scope="col" className="px-4 py-3">Who</th>
              <th scope="col" className="px-4 py-3">Action</th>
              <th scope="col" className="px-4 py-3">Entity</th>
              <th scope="col" className="px-4 py-3">Change</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line align-top">
            {rows.length === 0 && <tr><td colSpan={5} className="px-4 py-8 text-center text-muted">Nothing logged yet.</td></tr>}
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap px-4 py-3 text-xs">{formatDateTime(r.createdAt)}</td>
                <td className="px-4 py-3 text-xs">{r.actor}</td>
                <td className="px-4 py-3 font-sans tracking-wide text-xs">{r.action}</td>
                <td className="px-4 py-3 text-xs">{r.entity}<span className="block font-sans tracking-wide text-[10px] text-muted">{r.entityId?.slice(0, 12)}</span></td>
                <td className="px-4 py-3">
                  <details>
                    <summary className="cursor-pointer text-xs font-semibold">View</summary>
                    <pre className="mt-1 max-w-xl overflow-x-auto whitespace-pre-wrap text-[11px] text-muted">{JSON.stringify({ before: r.before, after: r.after }, null, 2)}</pre>
                  </details>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <nav className="mt-4 flex justify-between text-sm" aria-label="Pagination">
        <span className="text-muted">{n} entries</span>
        <span className="flex gap-2">
          {page > 1 && <Link className="inline-flex min-h-11 items-center rounded-lg border border-line bg-surface px-4 md:min-h-0 md:py-1" href={`?page=${page - 1}`}>← Newer</Link>}
          {page * PAGE < n && <Link className="inline-flex min-h-11 items-center rounded-lg border border-line bg-surface px-4 md:min-h-0 md:py-1" href={`?page=${page + 1}`}>Older →</Link>}
        </span>
      </nav>
    </>
  );
}
