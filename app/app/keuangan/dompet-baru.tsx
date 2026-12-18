/** Catatan Keuangan — buat dompet (?jenis=KELUARGA untuk langsung memilih Keluarga). */
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Check, Search, User, Users } from 'lucide-react-native';

import { TextInput } from '@/components/ui/ThemedTextInput';
import { KeyboardSafeView } from '@/components/ui/KeyboardSafeView';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { createDompet, type JenisDompet } from '@/api/keuangan';
import { CURRENCIES, KeuHeader, KeuTabs, PrivacyNote } from '@/components/keuangan/KeuBits';
import { LAST_DOMPET_KEY } from '@/components/keuangan/InviteCard';
import { ApiError } from '@/types/api';
import { goBack } from '@/utils/nav';
import { nc } from '@/theme/ThemeRoot';

export default function DompetBaru() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const showToast = useToast((s) => s.show);
  const p = useLocalSearchParams<{ jenis?: string }>();
  const [nama, setNama] = useState('');
  const [jenis, setJenis] = useState<JenisDompet>(p.jenis === 'KELUARGA' ? 'KELUARGA' : 'PRIBADI');
  const [mataUang, setMataUang] = useState('IDR');
  const [cari, setCari] = useState('');
  const lang = i18n.language === 'en' ? 'en' : 'id';
  const needle = cari.trim().toLowerCase();
  const list = CURRENCIES.filter((c) => !needle || c.code.toLowerCase().includes(needle) || c[lang].toLowerCase().includes(needle));

  const save = useMutation({
    mutationFn: () => createDompet({ nama: nama.trim(), jenis, mataUang }),
    onSuccess: async (d) => {
      await AsyncStorage.setItem(LAST_DOMPET_KEY, d.id);
      void qc.invalidateQueries({ queryKey: ['keu'] });
      showToast(t('keu.wallet_created'), 'success');
      router.replace(`/keuangan?dompet=${d.id}` as never);
    },
    onError: (e) => showToast(e instanceof ApiError ? e.message : t('error.network'), 'error'),
  });

  return (
    <View className="flex-1 bg-neutral-50">
      <KeuHeader title={t('keu.new_wallet')} onBack={() => goBack(router)} />
      <KeyboardSafeView className="flex-1">
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 28, gap: 14 }} keyboardShouldPersistTaps="handled">
          <View>
            <Text className="text-xs font-extrabold text-neutral-600 mb-1.5">{t('keu.wallet_name')}</Text>
            <View className="flex-row items-center bg-card border border-neutral-200 rounded-2xl px-3">
              <TextInput
                value={nama}
                onChangeText={setNama}
                maxLength={60}
                placeholder={jenis === 'KELUARGA' ? t('keu.wallet_name_ph_family') : t('keu.wallet_name_ph')}
                placeholderTextColor={nc('#A3A3A3')}
                className="flex-1 py-3 text-[13px] font-semibold text-neutral-900"
              />
              <Text className="text-[10px] text-neutral-400">{nama.length}/60</Text>
            </View>
          </View>
          <View>
            <Text className="text-xs font-extrabold text-neutral-600 mb-1.5">{t('keu.wallet_type')}</Text>
            <KeuTabs
              value={jenis}
              onChange={setJenis}
              options={[
                { value: 'PRIBADI', label: t('keu.personal'), icon: <User size={13} color={jenis === 'PRIBADI' ? '#fff' : nc('#737373')} /> },
                { value: 'KELUARGA', label: t('keu.family'), icon: <Users size={13} color={jenis === 'KELUARGA' ? '#fff' : nc('#737373')} /> },
              ]}
            />
            <Text className="text-[11px] text-neutral-500 mt-1.5 leading-4">
              {jenis === 'KELUARGA' ? t('keu.family_hint') : t('keu.personal_hint')}
            </Text>
          </View>
          <View>
            <Text className="text-xs font-extrabold text-neutral-600 mb-1.5">{t('keu.currency')}</Text>
            <View className="bg-card border border-neutral-200 rounded-2xl overflow-hidden">
              <View className="flex-row items-center gap-2 px-3 border-b border-neutral-100">
                <Search size={14} color={nc('#A3A3A3')} />
                <TextInput value={cari} onChangeText={setCari} placeholder={t('keu.currency_search')} placeholderTextColor={nc('#A3A3A3')} className="flex-1 py-2.5 text-xs text-neutral-900" />
              </View>
              <ScrollView style={{ maxHeight: 230 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                {list.map((c) => {
                  const on = c.code === mataUang;
                  return (
                    <Pressable key={c.code} onPress={() => setMataUang(c.code)} className={`flex-row items-center gap-2 px-3 py-2.5 border-b border-neutral-100 ${on ? 'bg-brand-50' : ''}`}>
                      <Text className={`w-10 text-xs font-extrabold ${on ? 'text-brand-700' : 'text-neutral-700'}`}>{c.code}</Text>
                      <Text className={`flex-1 text-xs ${on ? 'font-bold text-brand-700' : 'text-neutral-600'}`} numberOfLines={1}>
                        {c[lang]}
                      </Text>
                      {on ? <Check size={15} color="#EA580C" /> : null}
                    </Pressable>
                  );
                })}
                {!list.length ? <Text className="text-xs text-neutral-500 text-center py-4">{t('keu.no_result')}</Text> : null}
              </ScrollView>
            </View>
            <Text className="text-[11px] text-neutral-500 mt-1.5">{t('keu.currency_hint')}</Text>
          </View>
          <PrivacyNote />
          <Button label={t('keu.create_wallet')} onPress={() => save.mutate()} loading={save.isPending} disabled={nama.trim().length < 2} fullWidth size="lg" />
        </ScrollView>
      </KeyboardSafeView>
    </View>
  );
}
