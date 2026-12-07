import AdminMotsBannis from '@/components/AdminMotsBannis';

/**
 * Les mots bannis (spec 014, T072). Ils vivaient dans l'admin de La Place ;
 * La Place retirée, ils filtrent les mots du Passage et la phrase des avatars. On les
 * atteint depuis `/admin/outils`.
 */
export default function MotsBannisPage() {
  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold text-content">Mots bannis</h1>
      <AdminMotsBannis />
    </div>
  );
}
