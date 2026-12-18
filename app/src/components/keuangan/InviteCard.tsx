/** Kartu undangan dompet keluarga (Catatan Keuangan 2.5.2) — Terima / Tolak. */
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Send } from 'lucide-react-native';

import { useToast } from '@/components/ui/Toast';
import { acceptInvite, rejectInvite, type UndanganDompet } from '@/api/keuangan';
import { ApiError } from '@/types/api';
import { gx } from '@/theme/gradient';

/** Dompet terakhir dibuka (disimpan di HP ini). */
export const LAST_DOMPET_KEY = 'keu:lastDompet';

export function InviteCard({ u, onDone }: { u: UndanganDompet; onDone?: (dompetId: string) => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const showToast = useToast((s) => s.show);
  const act = useMutation({
    mutationFn: (accept: boolean) => (accept ? acceptInvite(u.dompetId) : rejectInvite(u.dompetId)),
    onSuccess: (_r, accept) => {
      void qc.invalidateQueries({ queryKey: ['keu'] });
      showToast(accept ? t('keu.invite_accepted') : t('keu.invite_rejected'), 'success');
      if (accept) onDone?.(u.dompetId);
    },
    onError: (e) => showToast(e instanceof ApiError ? e.message : t('error.network'), 'error'),
  });
  return (
    <View className="bg-brand-50 border border-brand-200 rounded-2xl p-3">
      <View className="flex-row gap-2.5 items-start">
        <View {...gx('w-9 h-9 rounded-xl bg-brand-500 items-center justify-center')}>
          <Send size={16} color="#fff" />
        </View>
        <View className="flex-1">
          <Text className="text-[13px] font-extrabold text-neutral-900" numberOfLines={1}>
            {t('keu.invite_title')}
          </Text>
          <Text className="text-[11.5px] text-neutral-700 leading-4 mt-0.5" numberOfLines={3}>
            {t('keu.invite_body', { name: u.pengundang ?? t('keu.family_member'), wallet: u.nama, cur: u.mataUang })}
          </Text>
        </View>
      </View>
      <Text className="text-[10.5px] text-brand-800 leading-4 mt-2">{t('keu.invite_note')}</Text>
      <View className="flex-row gap-2 mt-2.5">
        <Pressable onPress={() => act.mutate(false)} disabled={act.isPending} className="flex-1 h-10 rounded-xl bg-card border border-brand-200 items-center justify-center">
          <Text className="text-[13px] font-bold text-brand-700">{t('keu.reject')}</Text>
        </Pressable>
        <Pressable
          onPress={() => act.mutate(true)}
          disabled={act.isPending}
          {...gx('flex-1 h-10 rounded-xl bg-brand-500 items-center justify-center')}
        >
          {act.isPending ? <ActivityIndicator color="#fff" size="small" /> : <Text className="text-[13px] font-bold text-white">{t('keu.accept')}</Text>}
        </Pressable>
      </View>
    </View>
  );
}

