import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, BellRing, RefreshCw, Search } from "lucide-react";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { useAppRole } from "@/contexts/AppRoleContext";
import { dataService } from "@/lib/dataService";
import type { InternalReminderTrackingEntry } from "@/lib/dataService";
import { getDossierStatusLabel } from "@/lib/statusLabels";

export default function AdminRelances() {
  const role = useAppRole();
  const [entries, setEntries] = useState<InternalReminderTrackingEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setEntries(await dataService.getInternalReminderTracking());
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Impossible de charger le suivi des relances.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const filtered = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("fr");
    if (!query) return entries;
    return entries.filter((entry) => [
      entry.dossier.new_folder_number,
      entry.recipientName,
      entry.recipientRole,
      getDossierStatusLabel(entry.dossier.new_status),
    ].some((value) => value.toLocaleLowerCase("fr").includes(query)));
  }, [entries, search]);

  if (role !== "Admin") {
    return <main className="p-8"><h1 className="text-xl font-semibold text-slate-900 dark:text-white">Accès réservé à l’administration</h1></main>;
  }

  return (
    <main className="w-full space-y-6 pb-12">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"><BellRing className="h-5 w-5" /></span>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-950 dark:text-white">Suivi des relances</h1>
        </div>
        <button type="button" onClick={() => void refresh()} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />Actualiser</button>
      </header>

      <label className="relative block w-full sm:max-w-sm">
        <span className="sr-only">Rechercher un dossier ou un destinataire</span>
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Dossier, destinataire ou rôle…" className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 shadow-sm outline-none focus:border-blue-400 focus:ring-4 focus:ring-blue-500/10 dark:border-slate-700 dark:bg-slate-950 dark:text-white" />
      </label>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] text-left">
            <thead><tr className="border-b border-slate-100 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-900/60">
              <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Dossier</th>
              <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Destinataire</th>
              <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Statut actuel</th>
              <th className="px-5 py-3 text-center text-xs font-semibold uppercase tracking-wide text-slate-500">Total</th>
              <th className="px-5 py-3 text-center text-xs font-semibold uppercase tracking-wide text-slate-500">Automatiques</th>
              <th className="px-5 py-3 text-center text-xs font-semibold uppercase tracking-wide text-slate-500">Manuelles</th>
              <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Dernier envoi</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {error ? <tr><td colSpan={7} className="px-5 py-12 text-center text-sm text-red-700"><span className="inline-flex items-center gap-2"><AlertCircle className="h-4 w-4" />{error}</span></td></tr>
                : loading ? <tr><td colSpan={7} className="px-5 py-12 text-center text-sm text-slate-500">Chargement…</td></tr>
                  : filtered.length === 0 ? <tr><td colSpan={7} className="px-5 py-12 text-center text-sm text-slate-500">Aucune relance enregistrée.</td></tr>
                    : filtered.map((entry) => {
                      const automaticCount = entry.history.filter((item) => item.origin === "automatic").length;
                      const manualCount = entry.history.filter((item) => item.origin === "manual").length;
                      return <tr key={entry.dossier.new_folderid} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/50">
                        <td className="px-5 py-4"><p className="font-semibold text-slate-900 dark:text-white">{entry.dossier.new_folder_number}</p><p className="mt-0.5 text-xs text-slate-500">{entry.dossier.new_document_type === 100 ? "Facture" : "Dossier"}</p></td>
                        <td className="px-5 py-4"><p className="font-medium text-slate-900 dark:text-slate-100">{entry.recipientName}</p><p className="mt-0.5 text-xs text-slate-500">{entry.recipientRole}</p></td>
                        <td className="px-5 py-4 text-sm text-slate-700 dark:text-slate-300">{getDossierStatusLabel(entry.dossier.new_status)}</td>
                        <td className="px-5 py-4 text-center font-semibold tabular-nums">{entry.reminderCount}</td>
                        <td className="px-5 py-4 text-center tabular-nums">{automaticCount}</td>
                        <td className="px-5 py-4 text-center tabular-nums">{manualCount}</td>
                        <td className="px-5 py-4 text-sm text-slate-600 dark:text-slate-300">{format(new Date(entry.lastReminderAt), "d MMM yyyy 'à' HH:mm", { locale: fr })}</td>
                      </tr>;
                    })}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
