import { Text, View } from 'react-native';
import { PressableScale } from '@/components/ui/PressableScale';
import { haptic } from '@/lib/haptics';
import { gx } from '@/theme/gradient';

type Option<T extends string> = {
  value: T;
  label: string;
};

type Props<T extends string> = {
  value: T | '';
  options: Option<T>[];
  onChange: (v: T) => void;
  label?: string;
};

/**
 * Pill-style segmented control — equivalent radio buttons.
 * Untuk gender, tipe bayar, dll dengan opsi terbatas.
 */
export function SegmentedControl<T extends string>({ value, options, onChange, label }: Props<T>) {
  return (
    <View>
      {label ? <Text className="text-xs font-medium text-neutral-600 mb-1">{label}</Text> : null}
      <View className="flex-row gap-2">
        {options.map((opt) => {
          const selected = value === opt.value;
          return (
            <PressableScale
              key={opt.value}
              onPress={() => {
                if (opt.value !== value) haptic.select();
                onChange(opt.value);
              }}
              scaleTo={0.96}
              containerStyle={{ flex: 1 }}
              {...gx(`py-2.5 rounded-lg border items-center ${
                selected
                  ? 'bg-brand-500 border-brand-500'
                  : 'bg-card border-neutral-200'
              }`)}
            >
              <Text
                className={`text-sm font-medium ${
                  selected ? 'text-white' : 'text-neutral-700'
                }`}
              >
                {opt.label}
              </Text>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}
