import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Database, Download, Upload, AlertTriangle } from 'lucide-react';
import toast from 'react-hot-toast';
import { backupApi } from '../api';
import LoadingSkeleton from '../components/ui/LoadingSkeleton';

export default function BackupPage() {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [exporting, setExporting] = useState(false);
  const [restoring, setRestoring] = useState(false);

  const { data: summary, isLoading } = useQuery({
    queryKey: ['backup-summary'],
    queryFn: async () => (await backupApi.getSummary()).data.data,
  });

  const handleExport = async () => {
    setExporting(true);
    try {
      const res = await backupApi.export();
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = `alraxma-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      window.URL.revokeObjectURL(url);
      toast.success('Backup saved to your computer');
    } catch {
      toast.error('Backup failed');
    } finally {
      setExporting(false);
    }
  };

  const handleRestore = async (file: File) => {
    const confirmed = window.confirm(
      'This will replace ALL current data with the backup file. Are you sure you want to continue?'
    );
    if (!confirmed) return;

    setRestoring(true);
    try {
      const text = await file.text();
      const payload = JSON.parse(text);
      await backupApi.restore(payload);
      await queryClient.invalidateQueries();
      toast.success('Data restored successfully');
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Restore failed';
      toast.error(msg);
    } finally {
      setRestoring(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const stats = [
    { label: 'Products', value: summary?.products },
    { label: 'Customers', value: summary?.customers },
    { label: 'Sales', value: summary?.sales },
    { label: 'Purchases', value: summary?.purchases },
    { label: 'Employees', value: summary?.employees },
    { label: 'Users', value: summary?.users },
  ];

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Data Backup</h1>
        <p className="mt-1 text-sm text-brand-deep/70 dark:text-ui-card/70">
          Save a full copy of your system data to your computer. If the system crashes, you can restore from this file.
        </p>
      </div>

      {isLoading ? (
        <LoadingSkeleton />
      ) : (
        <div className="card">
          <div className="mb-4 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-primary/15">
              <Database size={20} className="text-brand-primary" />
            </div>
            <div>
              <h3 className="font-semibold">Current Data Summary</h3>
              <p className="text-sm text-brand-deep/70 dark:text-ui-card/70">
                {summary?.totalRecords ?? 0} total records in the system
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {stats.map((item) => (
              <div key={item.label} className="rounded-lg bg-ui-bg p-3 dark:bg-brand-deep/30">
                <p className="text-xs text-brand-deep/60 dark:text-ui-card/60">{item.label}</p>
                <p className="text-lg font-bold">{item.value ?? 0}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card">
        <h3 className="mb-2 font-semibold">Download Backup</h3>
        <p className="mb-4 text-sm text-brand-deep/70 dark:text-ui-card/70">
          Click the button below to save all system data as a JSON file on your computer.
        </p>
        <button
          type="button"
          onClick={handleExport}
          disabled={exporting}
          className="btn-primary inline-flex items-center gap-2"
        >
          <Download size={18} />
          {exporting ? 'Saving backup...' : 'Save Full Backup to Computer'}
        </button>
      </div>

      <div className="card border-accent-warning/30">
        <div className="mb-4 flex items-start gap-3">
          <AlertTriangle size={20} className="mt-0.5 shrink-0 text-accent-warning" />
          <div>
            <h3 className="font-semibold">Restore Backup</h3>
            <p className="mt-1 text-sm text-brand-deep/70 dark:text-ui-card/70">
              Upload a previously saved backup file to restore all data. This replaces current data in the system.
            </p>
          </div>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleRestore(file);
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={restoring}
          className="inline-flex items-center gap-2 rounded-lg border border-brand-primary px-4 py-2.5 text-sm font-medium text-brand-primary transition-colors hover:bg-brand-primary/10 disabled:opacity-50"
        >
          <Upload size={18} />
          {restoring ? 'Restoring...' : 'Upload & Restore Backup File'}
        </button>
      </div>
    </div>
  );
}
